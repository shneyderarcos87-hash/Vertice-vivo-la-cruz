import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Bot, MessageCircle, Send, Sparkles, X } from 'lucide-react';
import {
  answerVerticeQuestion,
  CHATBOT_QUICK_PROMPTS,
  ChatbotAction,
} from '../lib/chatbotKnowledge';
import { AppScreen } from '../types';

interface ChatItem {
  id: string;
  role: 'user' | 'bot';
  text: string;
  actions?: ChatbotAction[];
}

interface VerticeChatbotProps {
  onNavigate: (screen: AppScreen, filterCategory?: string) => void;
  onOpenTokens: () => void;
  hasBottomMiniBar?: boolean;
}

const WELCOME_MSG: ChatItem = {
  id: 'welcome',
  role: 'bot',
  text:
    '¡Hola! Soy el **Chatbot de Vértice Vivo**. Conozco toda la app al detalle: botones, módulos, atajos, mensajes, películas, Top 5 tráilers, Rocola MP3/Videos, Mi rocola personalizada, Facebook Live, juegos y Banco de tokens. ¿En qué te ayudo hoy?',
  actions: [
    { label: 'Publicar anuncio', screen: 'publish' },
    { label: 'Banco de tokens', openTokens: true },
    { label: 'Abrir Rocola', screen: 'vertice_box', filterCategory: 'tocadisco' },
  ],
};

function renderFormattedText(text: string): React.ReactNode {
  const lines = text.split('\n');
  return lines.map((line, lineIdx) => {
    const parts = line.split(/(\*\*[^*]+\*\*)/g);
    return (
      <React.Fragment key={lineIdx}>
        {parts.map((part, i) => {
          if (part.startsWith('**') && part.endsWith('**')) {
            return (
              <strong key={i} className="font-extrabold">
                {part.slice(2, -2)}
              </strong>
            );
          }
          return <React.Fragment key={i}>{part}</React.Fragment>;
        })}
        {lineIdx < lines.length - 1 && <br />}
      </React.Fragment>
    );
  });
}

export const VerticeChatbot: React.FC<VerticeChatbotProps> = ({
  onNavigate,
  onOpenTokens,
  hasBottomMiniBar = false,
}) => {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatItem[]>([WELCOME_MSG]);
  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
      window.setTimeout(() => inputRef.current?.focus(), 120);
    }
  }, [open, messages.length]);

  const sendQuestion = (raw: string) => {
    const q = raw.trim();
    if (!q) return;
    const reply = answerVerticeQuestion(q);
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', text: q },
      {
        id: `b-${Date.now() + 1}`,
        role: 'bot',
        text: reply.text,
        actions: reply.actions,
      },
    ]);
    setInput('');
  };

  const handleAction = (action: ChatbotAction) => {
    if (action.openTokens) {
      setOpen(false);
      onOpenTokens();
      return;
    }
    if (action.screen) {
      setOpen(false);
      onNavigate(action.screen, action.filterCategory);
    }
  };

  return (
    <>
      {/* Compact Round Floating Chatbot Trigger Button */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? 'Cerrar Chatbot' : 'Abrir Chatbot de ayuda'}
        title="Chatbot · Ayuda y atajos de Vértice Vivo"
        className={`vv-keep-size fixed right-3 sm:right-5 z-40 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-gradient-to-br from-[#16b84e] to-[#0d8c39] hover:from-[#13a043] hover:to-[#0a7530] text-white border-2 border-[#ffd62e] shadow-xl flex items-center justify-center cursor-pointer transition-transform active:scale-95 hover:scale-105 ${
          hasBottomMiniBar ? 'bottom-36 md:bottom-20' : 'bottom-20 md:bottom-5'
        }`}
      >
        {open ? (
          <X className="w-4 h-4 sm:w-5 sm:h-5" />
        ) : (
          <Bot className="w-5 h-5 text-[#ffd62e]" />
        )}
      </button>

      {/* Chatbot Drawer / Modal */}
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Chatbot de ayuda de Vértice Vivo"
          className={`fixed right-3 sm:right-5 z-50 w-[calc(100vw-24px)] max-w-sm rounded-3xl bg-white dark:bg-[#161f27] border-2 border-[#16b84e]/60 shadow-2xl overflow-hidden flex flex-col max-h-[72dvh] vv-pop-in ${
            hasBottomMiniBar ? 'bottom-52 md:bottom-36' : 'bottom-36 md:bottom-20'
          }`}
        >
          {/* Header */}
          <div className="bg-gradient-to-r from-[#0d5c29] via-[#16b84e] to-[#0d8c39] px-4 py-3 text-white flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-white/15 border border-[#ffd62e]/70 flex items-center justify-center shrink-0">
                <Bot className="w-5 h-5 text-[#ffd62e]" />
              </div>
              <div className="min-w-0">
                <p className="font-display font-extrabold text-sm leading-tight truncate flex items-center gap-1">
                  <span>Chatbot Vértice Vivo</span>
                  <Sparkles className="w-3.5 h-3.5 text-[#ffd62e] shrink-0" />
                </p>
                <p className="text-[11px] text-emerald-100 truncate">
                  Guía, dudas y atajos de toda la app
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Cerrar chatbot"
              className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5 bg-slate-50/70 dark:bg-[#0e1419]/60">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed shadow-xs ${
                    m.role === 'user'
                      ? 'bg-[#16b84e] text-white rounded-br-sm'
                      : 'bg-white dark:bg-[#161f27] text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-bl-sm'
                  }`}
                >
                  {renderFormattedText(m.text)}
                </div>
                {m.role === 'bot' && m.actions && m.actions.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5 max-w-[95%]">
                    {m.actions.map((act) => (
                      <button
                        key={act.label}
                        type="button"
                        onClick={() => handleAction(act)}
                        className="px-2.5 py-1 rounded-xl bg-amber-100 dark:bg-amber-950/50 hover:bg-[#ffd62e] text-amber-900 dark:text-[#ffd62e] dark:hover:text-slate-950 border border-amber-300/70 dark:border-amber-700/60 text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <span>{act.label}</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            <div ref={endRef} />
          </div>

          {/* Quick prompts */}
          <div className="px-3 py-2 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161f27] flex gap-1.5 overflow-x-auto shrink-0">
            {CHATBOT_QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => sendQuestion(prompt)}
                className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-slate-700 dark:text-slate-200 text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1"
              >
                <MessageCircle className="w-3 h-3 text-[#16b84e]" />
                <span>{prompt}</span>
              </button>
            ))}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendQuestion(input);
            }}
            className="p-2.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161f27] flex items-center gap-2 shrink-0"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Escribe tu pregunta..."
              className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs sm:text-sm"
            />
            <button
              type="submit"
              disabled={!input.trim()}
              aria-label="Enviar pregunta"
              className="w-10 h-10 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
};
