import { beforeEach, describe, expect, it } from 'vitest'

import type { ChatMessage } from '@/lib/chat-messages'
import { $clarifyRequests } from '@/store/clarify'
import { $messages } from '@/store/session'
import type { SessionResumeResponse } from '@/types/hermes'

import { bindPendingClarifyFromResume, restorePendingClarify } from './index'

function clarifyMessage(args: Extract<ChatMessage['parts'][number], { type: 'tool-call' }>['args']): ChatMessage {
  return {
    id: 'assistant-1',
    role: 'assistant',
    parts: [
      {
        args,
        result: undefined,
        toolCallId: 'call-1',
        toolName: 'clarify',
        type: 'tool-call'
      }
    ]
  }
}

describe('restorePendingClarify', () => {
  beforeEach(() => {
    $clarifyRequests.set({})
    $messages.set([])
  })

  it('restores batch questions and locked answers from a reconnect snapshot', () => {
    const restored = restorePendingClarify(
      {
        pending_clarify: {
          answers: { q0: 'red' },
          questions: [
            { choices: ['red', 'blue'], multi_select: false, qid: 'q0', question: 'Color?' },
            { choices: null, multi_select: false, qid: 'q1', question: 'Name?' }
          ],
          request_id: 'request-batch'
        }
      } as unknown as SessionResumeResponse,
      'session-1'
    )

    expect(restored).toBe(true)
    expect($clarifyRequests.get()['session-1']).toMatchObject({
      lockedAnswers: { q0: 'red' },
      question: '',
      questions: [
        { qid: 'q0', question: 'Color?' },
        { qid: 'q1', question: 'Name?' }
      ],
      requestId: 'request-batch',
      sessionId: 'session-1'
    })
  })

  it('binds a cold-resumed single clarify card to the pending request identity', () => {
    const response = {
      pending_clarify: {
        choices: ['staging', 'production'],
        multi_select: false,
        question: 'Which deployment target?',
        request_id: 'request-single',
        tool_id: 'call-1'
      }
    } as unknown as SessionResumeResponse

    const bound = bindPendingClarifyFromResume(
      [clarifyMessage({ choices: ['staging', 'production'], question: 'Which deployment target?' })],
      response
    )

    expect(bound[0]?.parts[0]).toMatchObject({ args: { request_id: 'request-single' } })
  })

  it('binds a cold-resumed batch clarify card to the pending request identity', () => {
    const response = {
      pending_clarify: {
        questions: [
          { choices: ['red', 'blue'], multi_select: false, qid: 'q0', question: 'Color?' },
          { choices: null, multi_select: false, qid: 'q1', question: 'Name?' }
        ],
        request_id: 'request-batch',
        tool_id: 'call-1'
      }
    } as unknown as SessionResumeResponse

    const bound = bindPendingClarifyFromResume(
      [clarifyMessage({ questions: [{ question: 'Color?' }, { question: 'Name?' }] })],
      response
    )

    expect(bound[0]?.parts[0]).toMatchObject({ args: { request_id: 'request-batch' } })
  })
})