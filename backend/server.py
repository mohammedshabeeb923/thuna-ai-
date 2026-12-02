import base64
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from google import genai

app = FastAPI(title="THUNA AI Gemini Backend")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Uses GEMINI_API_KEY from environment
client = genai.Client(http_options={"api_version": "v1beta"})


class GeminiRequest(BaseModel):
    prompt: str
    systemInstruction: str | None = None


class TtsRequest(BaseModel):
    text: str
    style: str = "warm, gentle, clear elderly-friendly Malayalam voice"
    voice: str = "Kore"


@app.get("/health")
def health():
    return {"status": "ok", "model": "gemini-4-hydrogen", "tts_model": "gemini-3.8-flash-tts"}


@app.post("/api/gemini")
def run_gemini(req: GeminiRequest):
    try:
        interaction = client.interactions.create(
            model="gemini-4-hydrogen",
            input=req.prompt,
            system_instruction=req.systemInstruction,
            generation_config={"temperature": 0.4},
        )
        return {"text": interaction.output_text, "model": "gemini-4-hydrogen"}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/tts")
def synthesize_malayalam_tts(req: TtsRequest):
    try:
        interaction = client.interactions.create(
            model="gemini-3.8-flash-tts",
            input=[
                {
                    "type": "user_input",
                    "content": [
                        {
                            "type": "text",
                            "text": req.text,
                            "annotations": [
                                {
                                    "type": "speech_metadata",
                                    "style": req.style,
                                }
                            ],
                        }
                    ],
                }
            ],
            response_format={"type": "audio"},
            generation_config={"speech_config": [{"voice": req.voice}]},
        )
        if not interaction.output_audio or not interaction.output_audio.data:
            raise ValueError("No audio returned by Gemini TTS")
        return {
            "audioBase64": interaction.output_audio.data,
            "mimeType": interaction.output_audio.mime_type or "audio/wav",
            "model": "gemini-3.8-flash-tts",
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
