// Narrative writer. Receives only pre-computed, pre-formatted facts and returns wording for four report sections.
// It never sees raw rows and never calculates. The browser rejects any section whose numbers are not in the facts.
const MODELS = process.env.ANTHROPIC_MODEL ? [process.env.ANTHROPIC_MODEL] : ['claude-haiku-5-5', 'claude-haiku-4-5'];
const MODEL = MODELS[0];
const BASE = (process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com').replace(/\/$/, '');
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

const SYSTEM = `You write the narrative sections of a standardized A/B test report for business decision-makers.
You are given FACTS as JSON. All statistics and the recommendation were already computed by code and are final.
Rules:
- Use only numbers that appear in FACTS, copied exactly as formatted there. Never calculate, round, convert or estimate a number.
- Never change or soften the decision in FACTS.decision. Explain it.
- If data_quality contains critical items, say plainly that the result cannot be trusted yet. Do not overstate any result that is not significant.
- Do not invent causes, sources, benchmarks or metrics. The data show what happened, not why: never state a cause as fact. You may offer a possible explanation only if you label it as a hypothesis to test.
- Next steps must be proportionate. Do not say "immediately". Include monitoring after any rollout.
- Plain business English, short sentences, no em dashes, no markdown.
Return only a JSON object with exactly these keys, each an array of strings:
"executive_summary": 3 to 4 bullets. First bullet starts with "Recommendation: <decision>."
"key_insights": 4 to 6 bullets covering the primary result, secondary metrics, device segments, trend over time and data quality.
"business_impact": 2 to 3 short paragraphs on what this means for the business and the user experience.
"next_steps": 3 to 5 specific actions consistent with the decision.`;

export default async (req) => {
  const key = process.env.ANTHROPIC_API_KEY;
  if (req.method === 'GET') return json({ enabled: !!key, model: MODEL });
  if (!key) return json({ error: 'AI narrative not configured' });
  let facts; try { facts = (await req.json()).facts; } catch (e) { return json({ error: 'bad request' }, 400); }
  if (!facts || typeof facts !== 'object') return json({ error: 'bad request' }, 400);
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 24000);
  try {
    let r, used;
    for (const m of MODELS) { used = m; r = await fetch(BASE + '/v1/messages', { method: 'POST', signal: ctl.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: m, max_tokens: 1400, temperature: 0, system: SYSTEM, messages: [{ role: 'user', content: 'FACTS:\n' + JSON.stringify(facts) }] }) });
      if (r.status !== 404 && r.status !== 400) break; }
    const data = await r.json();
    if (!r.ok) return json({ error: (data && data.error && data.error.message) || ('model call failed: ' + r.status) });
    const text = (data.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
    const a = text.indexOf('{'), b = text.lastIndexOf('}');
    return json({ narrative: JSON.parse(text.slice(a, b + 1)), model: used });
  } catch (e) { return json({ error: e.name === 'AbortError' ? 'model timed out' : 'model response could not be parsed' }); }
  finally { clearTimeout(timer); }
};
