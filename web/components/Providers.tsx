'use client';
import { CssBaseline, ThemeProvider } from '@mui/material';
import { ChatProvider } from './chat/ChatContext';
import ChatLauncher from './chat/ChatLauncher';
import { theme } from './theme';

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <ChatProvider>
        {children}
        <ChatLauncher />
      </ChatProvider>
    </ThemeProvider>
  );
}
