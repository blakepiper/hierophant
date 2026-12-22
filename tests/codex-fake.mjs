#!/usr/bin/env node
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';

const scenario = readFileSync('scenario', 'utf8');
const calls = [];
const threadId = 'local-thread';
const turnId = 'test-turn';
const itemId = 'reply';
const send = (message) => process.stdout.write(JSON.stringify(message) + '\n');
const event = (method, params) => send({ method, params });
const complete = (status) => event('turn/completed', { threadId, turn: { id: turnId, status } });

assert.deepEqual(process.argv.slice(2, 5), ['app-server', '--listen', 'stdio://']);
createInterface({ input: process.stdin }).on('line', (line) => {
  const { id, method, params } = JSON.parse(line);
  calls.push(method ?? 'denied');
  writeFileSync('calls', JSON.stringify(calls));
  const reply = (result) => send({ id, result });

  switch (method) {
    case 'initialize':
      reply({ userAgent: 'fake' });
      break;
    case 'initialized':
      break;
    case 'model/list':
      reply({
        data: [
          {
            model: 'gpt-1.2-example',
            displayName: 'Example',
            isDefault: true,
            supportedReasoningEfforts: [{ reasoningEffort: 'low' }],
          },
          {
            model: 'other',
            displayName: 'Other',
            supportedReasoningEfforts: [{ reasoningEffort: 'medium' }, { reasoningEffort: 'high' }],
            defaultReasoningEffort: 'medium',
          },
        ],
      });
      break;
    case 'config/read':
      reply({
        config: {
          web_search: process.argv.includes('web_search="live"') ? 'live' : 'disabled',
          model_provider: scenario === 'provider' ? 'custom' : 'openai',
          chatgpt_base_url: 'https://chatgpt.com/backend-api/',
          approval_policy: 'never',
          sandbox_mode: 'read-only',
        },
      });
      break;
    case 'account/read':
      assert.equal(params.refreshToken, false);
      reply({ account: { type: scenario === 'auth' ? 'apiKey' : 'chatgpt' } });
      break;
    case 'account/rateLimits/read':
      reply({
        ordinaryUsageAllowed: scenario !== 'capacity',
        rateLimits: {
          credits: { hasCredits: scenario === 'credits', unlimited: false },
        },
      });
      break;
    case 'thread/start':
    case 'thread/resume':
      assert.equal(params.approvalPolicy, 'never');
      assert.equal(params.sandbox, 'read-only');
      if (method === 'thread/resume') {
        assert.equal(params.threadId, threadId);
        assert.equal(params.excludeTurns, true);
      }
      reply({
        thread: { id: threadId, status: { type: 'idle' } },
        cwd: process.cwd(),
        modelProvider: 'openai',
        approvalPolicy: 'never',
        sandbox: { type: 'readOnly', networkAccess: scenario === 'sandbox' },
      });
      break;
    case 'turn/start': {
      if (params.model) writeFileSync('selection', JSON.stringify([params.model, params.effort]));
      assert.equal(params.threadId, threadId);
      if (['quiz', 'recall', 'auto'].includes(scenario)) {
        assert.equal(
          params.input[0].text,
          scenario === 'auto'
            ? 'Explain addition'
            : scenario === 'quiz'
              ? 'Quiz me on what we just discussed.'
              : 'Quiz me with free recall',
        );
        reply({ turn: { id: turnId } });
        const text =
          (scenario === 'auto' ? '**Addition** combines quantities.\n\n' : '') +
          '```quiz\n' +
          JSON.stringify({
            question: 'Two plus two?',
            options: scenario === 'quiz' ? ['Three', 'Four'] : undefined,
            answer: 'Four',
            explanation: 'Count two pairs.',
          }) +
          '\n```';
        event('item/completed', {
          threadId,
          turnId,
          item: { type: 'agentMessage', id: itemId, text },
        });
        complete('completed');
        break;
      }
      if (scenario === 'research') {
        assert.ok(process.argv.includes('web_search="live"'));
        assert.equal(params.input[0].text, 'What causes tides?');
      } else assert.equal(params.input[0].text, 'Synthetic prompt');
      assert.deepEqual(params.sandboxPolicy, { type: 'readOnly', networkAccess: false });
      if (scenario === 'exit') process.exit(1);
      if (scenario === 'rpc') {
        send({ id, error: { code: -1, message: 'private diagnostic' } });
        break;
      }
      event('item/agentMessage/delta', { threadId, turnId, itemId, delta: 'Early' });
      reply({ turn: { id: turnId } });
      event('item/agentMessage/delta', { threadId, turnId: 'old', itemId, delta: 'stale' });
      event('item/agentMessage/delta', { threadId: 'elsewhere', turnId, itemId, delta: 'foreign' });
      if (scenario === 'stop') break;
      if (scenario === 'failed') {
        complete('failed');
        break;
      }
      event('item/agentMessage/delta', { threadId, turnId, itemId, delta: ' text' });
      const item = { type: 'agentMessage', id: itemId, text: 'Early text.' };
      event('item/completed', { threadId, turnId, item });
      event('item/completed', { threadId, turnId, item });
      event('item/agentMessage/delta', { threadId, turnId, itemId, delta: 'late' });
      complete('completed');
      complete('completed');
      break;
    }
    case 'turn/interrupt':
      assert.deepEqual(params, { threadId, turnId });
      reply({});
      complete('interrupted');
      break;
    default:
      throw new Error('Unexpected RPC');
  }
});
