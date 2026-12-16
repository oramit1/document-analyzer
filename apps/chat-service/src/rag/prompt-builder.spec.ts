import { buildPrompt, SYSTEM_PROMPT } from './prompt-builder.js';
import { I_DONT_KNOW_ANSWER } from './rag.constants.js';
import { scoredChunk } from './test-sources.js';

describe('buildPrompt', () => {
  const sources = [
    scoredChunk({ text: 'Line one\nLine two', page: 2, startLine: 4, endLine: 5 }),
    scoredChunk({ text: 'Another passage', page: 7, startLine: 10, endLine: 12 }),
  ];

  it('numbers the sources from 1 with their page and line range', () => {
    const { user } = buildPrompt('How long is the warranty?', sources);

    expect(user).toBe(
      [
        'Sources:',
        '',
        '[1] (page 2, lines 4-5)',
        'Line one',
        'Line two',
        '',
        '[2] (page 7, lines 10-12)',
        'Another passage',
        '',
        'Question: How long is the warranty?',
      ].join('\n'),
    );
  });

  it('puts the answering rules in the system instruction', () => {
    const { system } = buildPrompt('Q?', sources);

    expect(system).toBe(SYSTEM_PROMPT);
    expect(system).toContain('only information found in the sources');
    expect(system).toContain('[1]');
    expect(system).toContain(`reply exactly: ${I_DONT_KNOW_ANSWER}`);
  });

  it('adds the conversation before the sources when there is history', () => {
    const { user } = buildPrompt('And what does it not cover?', sources, 'User: Q1\nAssistant: A1');

    expect(
      user.startsWith('Conversation so far:\nUser: Q1\nAssistant: A1\n\nSources:\n\n[1]'),
    ).toBe(true);
    expect(user.endsWith('Question: And what does it not cover?')).toBe(true);
  });

  it('tells the model to take facts from the sources, not the conversation', () => {
    expect(SYSTEM_PROMPT).toContain('take every fact from the sources');
  });
});
