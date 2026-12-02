// Supabase Edge Function for secure server-side AI (Scam Analysis + Malayalam Companion)
// Deploy with: supabase functions deploy thuna-ai --no-verify-jwt (or JWT verified)
// Requires secret: supabase secrets set GEMINI_API_KEY=...

import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const apiKey = Deno.env.get('GEMINI_API_KEY');
    if (!apiKey) {
      return new Response(
        JSON.stringify({ error: 'GEMINI_API_KEY secret not set', fallbackRecommended: true }),
        { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { action, payload } = await req.json();
    const prompt =
      action === 'scam_scan'
        ? `Analyze this Kerala elder-safety message/image text for fraud (KSEB, bank impersonation, UPI, OTP, phishing links, urgency). Message: "${payload.text}". Return JSON: {riskScore:number, riskLevel:"Safe"|"Suspicious"|"High Risk", category:string, explanation:string, malayalamExplanation:string, indicators:string[], recommendedAction:string}`
        : `You are THUNA, a Malayalam/English/Manglish elder safety companion in Kerala. User said: "${payload.message}". Context: "${payload.context || ''}". Return JSON: {replyMl:string, replyEn:string, intent:"help"|"emergency"|"scam"|"medication"|"general", suggestSos:boolean, suggestScamCheck:boolean, suggestMedication:boolean}`;

    const geminiRes = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        model: 'gemini-4-hydrogen',
        input: prompt,
        response_mime_type: 'application/json',
        generation_config: { temperature: 0.3 },
      }),
    });

    if (!geminiRes.ok) {
      throw new Error(`Gemini HTTP ${geminiRes.status}`);
    }

    const data = await geminiRes.json();
    const outputs = (data?.steps || []).filter((s: { type: string }) => s.type === 'model_output');
    const text =
      data?.output_text ||
      outputs[outputs.length - 1]?.content?.find((c: { type: string }) => c.type === 'text')?.text ||
      '{}';

    return new Response(JSON.stringify({ ok: true, result: JSON.parse(text), provider: 'gemini-4-hydrogen' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: err instanceof Error ? err.message : 'Edge function error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
