import { describe, expect, it } from 'vitest'
import { TraeCatalog } from '../vendor/trae/src/catalog.ts'
import { TRAE_SOLO_FUNCTION, prepareSoloBody, traeWireTarget } from '../vendor/trae/src/solo.ts'
import { createTraeShim } from '../vendor/trae/src/shim.ts'
import type { TraeChatResult, TraeUpstreamClient } from '../vendor/trae/src/upstream.ts'

function bodyOf(request: string): Record<string, unknown> {
  return JSON.parse(request) as Record<string, unknown>
}

function catalogOf(rows: Array<{ id: string; name?: string; wireFunction?: string; wireConfigName?: string }>): TraeCatalog {
  const catalog = new TraeCatalog('cn')
  catalog.set(rows.map(row => ({
    id: row.id,
    name: row.name ?? row.id,
    ...row.wireFunction === undefined ? {} : { wireFunction: row.wireFunction },
    ...row.wireConfigName === undefined ? {} : { wireConfigName: row.wireConfigName },
  })))
  return catalog
}

describe('TRAE wire target resolution', () => {
  it('routes deepseek-v4.1-flash-1214 through solo_agent_remote and omits config_name', () => {
    const target = traeWireTarget('deepseek-v4.1-flash-1214', {
      id: 'deepseek-v4.1-flash-1214',
      name: 'DeepSeek-V4.1-Flash-1214',
      wireFunction: 'solo_agent',
    })
    expect(target).toEqual({
      model: 'deepseek-v4.1-flash-1214',
      function: 'solo_agent_remote',
      omitConfigName: true,
    })
  })

  it('maps directory group solo_agent to the chat-callable solo_agent_remote', () => {
    expect(traeWireTarget('Doubao-Seed-Code', {
      id: 'Doubao-Seed-Code',
      wireFunction: 'solo_agent',
    })).toEqual({
      model: 'Doubao-Seed-Code',
      function: 'solo_agent_remote',
      omitConfigName: false,
    })
  })

  it('preserves chat channels and the wire config name for ordinary models', () => {
    expect(traeWireTarget('glm-5.3', {
      id: 'glm-5.3',
      wireFunction: 'solo_work_remote',
    })).toEqual({ model: 'glm-5.3', function: 'solo_work_remote', omitConfigName: false })
    expect(traeWireTarget('glm-5.2', {
      id: 'glm-5.2',
      wireFunction: 'solo_work_lite',
      wireConfigName: 'GLM-5.2-Wire',
    })).toEqual({ model: 'GLM-5.2-Wire', function: 'solo_work_lite', omitConfigName: false })
  })

  it('leaves an unknown row on the default function', () => {
    expect(traeWireTarget('glm-5.2')).toEqual({ model: 'glm-5.2', omitConfigName: false })
  })
})

describe('prepareSoloBody wire envelope', () => {
  it('omits config_name only when the request explicitly opts out', () => {
    const withConfig = bodyOf(prepareSoloBody(JSON.stringify({
      model: 'glm-5.3', messages: [{ role: 'user', content: 'hi' }],
    })))
    expect(withConfig['config_name']).toBe('glm-5.3')
    expect(withConfig['function']).toBe(TRAE_SOLO_FUNCTION)

    const omitted = bodyOf(prepareSoloBody(JSON.stringify({
      model: 'deepseek-v4.1-flash-1214',
      function: 'solo_agent_remote',
      config_name: 'deepseek-v4.1-flash-1214',
      omit_config_name: true,
      messages: [{ role: 'user', content: 'hi' }],
    })))
    expect('config_name' in omitted).toBe(false)
    expect('omit_config_name' in omitted).toBe(false)
    expect(omitted['function']).toBe('solo_agent_remote')
    expect(omitted['model']).toBe('deepseek-v4.1-flash-1214')
  })
})

describe('TRAE shim chat forwarding', () => {
  async function startShim(rows: Parameters<typeof catalogOf>[0]): Promise<{
    shim: ReturnType<typeof createTraeShim>
    bodies: string[]
  }> {
    const bodies: string[] = []
    const client: TraeUpstreamClient = {
      async chatStream(bodyJson: string): Promise<TraeChatResult> {
        bodies.push(bodyJson)
        return {
          ok: true,
          response: new Response('data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n\n', {
            status: 200,
            headers: { 'Content-Type': 'text/event-stream' },
          }),
        }
      },
    }
    const shim = createTraeShim({ catalog: catalogOf(rows), client })
    await shim.ready
    return { shim, bodies }
  }

  it('stamps the catalog row wire fields onto the forwarded chat body', async () => {
    const { shim, bodies } = await startShim([{
      id: 'deepseek-v4.1-flash-1214',
      name: 'DeepSeek-V4.1-Flash-1214',
      wireFunction: 'solo_agent',
    }])
    try {
      const response = await fetch(`${shim.baseUrl()}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', authorization: `Bearer ${shim.token()}` },
        body: JSON.stringify({
          model: 'deepseek-v4.1-flash-1214',
          messages: [{ role: 'user', content: 'hi' }],
          stream: false,
        }),
      })
      expect(response.status).toBe(200)
      expect(bodies).toHaveLength(1)
      const forwarded = bodyOf(bodies[0] ?? '')
      expect(forwarded['model']).toBe('deepseek-v4.1-flash-1214')
      expect(forwarded['function']).toBe('solo_agent_remote')
      expect(forwarded['config_name']).toBe('deepseek-v4.1-flash-1214')
      expect(forwarded['omit_config_name']).toBe(true)
      expect(forwarded['messages']).toEqual([{ role: 'user', content: 'hi' }])
    } finally {
      await shim.close()
    }
  })

  it('keeps the default function for a catalog row with no wire function', async () => {
    const { shim, bodies } = await startShim([{ id: 'glm-5.2', name: 'GLM-5.2' }])
    try {
      const response = await fetch(`${shim.baseUrl()}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', authorization: `Bearer ${shim.token()}` },
        body: JSON.stringify({
          model: 'glm-5.2',
          messages: [{ role: 'user', content: 'hi' }],
          stream: false,
        }),
      })
      expect(response.status).toBe(200)
      const forwarded = bodyOf(bodies[0] ?? '')
      expect('function' in forwarded).toBe(false)
      expect(forwarded['config_name']).toBe('glm-5.2')
    } finally {
      await shim.close()
    }
  })
})
