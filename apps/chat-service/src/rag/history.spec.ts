import { MessageRole } from '@app/shared';
import {
  REWRITE_SYSTEM_PROMPT,
  buildRewritePrompt,
  cleanRewrite,
  formatHistory,
  type HistoryMessage,
} from './history.js';

const user = (content: string): HistoryMessage => ({ role: MessageRole.User, content });
const assistant = (content: string): HistoryMessage => ({ role: MessageRole.Assistant, content });

describe('formatHistory', () => {
  it('lists messages oldest first with their speaker', () => {
    const history = formatHistory([user('What is X?'), assistant('X is a grinder.')], 6);

    expect(history).toBe('User: What is X?\nAssistant: X is a grinder.');
  });

  it('keeps only the most recent messages up to the limit', () => {
    const messages = [user('Q1'), assistant('A1'), user('Q2'), assistant('A2')];

    expect(formatHistory(messages, 2)).toBe('User: Q2\nAssistant: A2');
  });

  it('removes citation markers from assistant messages', () => {
    const history = formatHistory(
      [assistant('It lasts three years [1]. It excludes misuse [2][3] and wear [1, 3].')],
      6,
    );

    expect(history).toBe('Assistant: It lasts three years. It excludes misuse and wear.');
  });

  it('leaves user messages as typed', () => {
    expect(formatHistory([user('What does [1] mean?')], 6)).toBe('User: What does [1] mean?');
  });

  it('is empty with no messages or a limit of 0', () => {
    expect(formatHistory([], 6)).toBe('');
    expect(formatHistory([user('Q1')], 0)).toBe('');
  });
});

describe('buildRewritePrompt', () => {
  it('gives the conversation and the latest question with the rewrite rules', () => {
    const prompt = buildRewritePrompt(
      'User: What is X?\nAssistant: A grinder.',
      'How does it work?',
    );

    expect(prompt.system).toBe(REWRITE_SYSTEM_PROMPT);
    expect(prompt.system).toContain('standalone search question');
    expect(prompt.system).toContain('do not answer it');
    expect(prompt.user).toBe(
      'Conversation:\nUser: What is X?\nAssistant: A grinder.\n\nLatest question: How does it work?',
    );
  });
});

describe('cleanRewrite', () => {
  it('trims, joins lines and drops surrounding quotes', () => {
    expect(cleanRewrite('  "How does the Aurora X2\n grinder work?"\n')).toBe(
      'How does the Aurora X2 grinder work?',
    );
  });

  it('is empty for a blank reply', () => {
    expect(cleanRewrite(' \n ')).toBe('');
  });
});
