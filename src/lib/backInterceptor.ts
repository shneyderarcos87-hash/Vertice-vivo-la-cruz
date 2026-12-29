import { useEffect, useRef } from 'react';

type BackInterceptorHandler = () => boolean;

interface InterceptorEntry {
  id: number;
  handler: BackInterceptorHandler;
}

let nextId = 1;
const stack: InterceptorEntry[] = [];

/**
 * Registers a single-step back interceptor while `active` is true.
 * Interceptors run in LIFO order before popping the main navigation stack,
 * so the "Regresar" button always undoes strictly ONE action or window.
 */
export function useBackInterceptor(active: boolean, onBack: () => void): void {
  const callbackRef = useRef(onBack);
  callbackRef.current = onBack;

  useEffect(() => {
    if (!active) return;
    const id = nextId++;
    stack.push({
      id,
      handler: () => {
        callbackRef.current();
        return true;
      },
    });
    return () => {
      const idx = stack.findIndex((item) => item.id === id);
      if (idx !== -1) stack.splice(idx, 1);
    };
  }, [active]);
}

/**
 * Executes the topmost registered single-step back interceptor.
 * Returns true if an internal action/panel/modal was undone.
 */
export function runTopBackInterceptor(): boolean {
  if (stack.length === 0) return false;
  const top = stack[stack.length - 1];
  try {
    return top.handler();
  } catch {
    return false;
  }
}
