-- Esquema del asistente HORUS (Supabase / Postgres 15+ con pgvector).
-- Se corre una vez (load_db.py lo aplica solo). Volver a correrlo borra y recrea las tablas.

create extension if not exists vector;

drop table if exists graph_edges;
drop table if exists graph_nodes;
drop table if exists papers;

create table papers (
  paper_id      text primary key,
  title         text not null,
  abstract      text not null default '',
  year          int,
  document_type text not null,
  journal       text,
  doi           text,
  authors       text[] not null default '{}',
  embedding     vector(1024),
  fts           tsvector generated always as (
                  setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
                  setweight(to_tsvector('english', coalesce(abstract, '')), 'B')) stored
);
create index papers_fts_idx on papers using gin (fts);
create index papers_year_idx on papers (year);
create index papers_type_idx on papers (document_type);
-- El índice HNSW se crea en load_db.py después de cargar los vectores (más rápido que fila a fila).

create table graph_nodes (
  id       text primary key,
  kind     text not null check (kind in ('paper', 'concept', 'group')),
  label    text not null,
  paper_id text references papers (paper_id)
);

-- Una fila por par y capa, con src < dst: el grafo no tiene dirección.
create table graph_edges (
  src      text not null references graph_nodes (id),
  dst      text not null references graph_nodes (id),
  relation text not null,
  source   text not null check (source in ('graphify', 'knn', 'coauthor')),
  weight   real not null
);
create index graph_edges_src_idx on graph_edges (src, weight desc);
create index graph_edges_dst_idx on graph_edges (dst, weight desc);

-- Búsqueda híbrida: coseno (pgvector) + full-text en inglés, fusionados con Reciprocal Rank Fusion (k = 60).
create or replace function match_papers(
  query_embedding vector(1024),
  query_text      text,
  match_count     int default 6,
  year_min        int default null,
  year_max        int default null,
  doc_types       text[] default null
) returns table (paper_id text, similarity real, rrf_score real)
language sql stable as $$
  with filtered as (
    select p.paper_id, p.embedding, p.fts from papers p
    where (year_min is null or p.year >= year_min)
      and (year_max is null or p.year <= year_max)
      and (doc_types is null or p.document_type = any (doc_types))
  ),
  semantic as (
    select f.paper_id, 1 - (f.embedding <=> query_embedding) as sim,
           row_number() over (order by f.embedding <=> query_embedding) as rnk
    from filtered f
    order by f.embedding <=> query_embedding
    limit 40
  ),
  lexical as (
    select f.paper_id,
           row_number() over (order by ts_rank_cd(f.fts, websearch_to_tsquery('english', query_text)) desc) as rnk
    from filtered f
    where query_text <> '' and f.fts @@ websearch_to_tsquery('english', query_text)
    order by ts_rank_cd(f.fts, websearch_to_tsquery('english', query_text)) desc
    limit 40
  ),
  fused as (
    select coalesce(s.paper_id, l.paper_id) as paper_id,
           coalesce(1.0 / (60 + s.rnk), 0) + coalesce(1.0 / (60 + l.rnk), 0) as rrf
    from semantic s full outer join lexical l on s.paper_id = l.paper_id
  )
  select fu.paper_id,
         (1 - (p.embedding <=> query_embedding))::real as similarity,
         fu.rrf::real as rrf_score
  from fused fu join papers p on p.paper_id = fu.paper_id
  order by fu.rrf desc
  limit match_count;
$$;

-- Vecinos de un conjunto de nodos: los per_node aristas de mayor peso de cada uno, en ambas direcciones.
create or replace function graph_neighbors(node_ids text[], per_node int default 12)
returns table (src text, dst text, relation text, source text, weight real)
language sql stable as $$
  select e.src, e.dst, e.relation, e.source, e.weight
  from unnest(node_ids) as n(id)
  cross join lateral (
    select * from (
      select g.src, g.dst, g.relation, g.source, g.weight from graph_edges g where g.src = n.id
      union all
      select g.src, g.dst, g.relation, g.source, g.weight from graph_edges g where g.dst = n.id
    ) both_dirs
    order by weight desc
    limit per_node
  ) e;
$$;

-- Cifras para la vista Productos.
create or replace function paper_stats()
returns json language sql stable as $$
  select json_build_object(
    'total', (select count(*) from papers),
    'with_doi', (select count(*) from papers where doi is not null and doi <> ''),
    'authors', (select count(distinct a) from papers, unnest(authors) a),
    'journals', (select count(distinct journal) from papers where journal is not null),
    'by_type', (select json_agg(t order by t.n desc) from (
        select document_type as type, count(*) as n from papers group by 1) t),
    'by_year', (select json_agg(y order by y.year) from (
        select year, count(*) as n from papers where year between 1950 and 2030 group by 1) y),
    'top_journals', (select json_agg(j order by j.n desc) from (
        select journal, count(*) as n from papers where journal is not null and journal <> ''
        group by 1 order by 2 desc limit 10) j),
    'graph', json_build_object(
        'nodes', (select count(*) from graph_nodes),
        'edges', (select count(*) from graph_edges),
        'by_source', (select json_object_agg(source, n) from (
            select source, count(*) as n from graph_edges group by 1) s))
  );
$$;
