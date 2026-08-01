import os
import logging
import asyncio
import httpx

logger = logging.getLogger(__name__)

GROQ_STT_URL = 'https://api.groq.com/openai/v1/audio/transcriptions'
GROQ_STT_MODEL = 'whisper-large-v3-turbo'


def get_groq_api_key() -> str:
    key = os.environ.get('GROQ_API_KEY', '')
    if key:
        return key
    env_path = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".env"))
    if os.path.exists(env_path):
        try:
            with open(env_path, "r", encoding="utf-8") as f:
                for line in f:
                    line = line.strip()
                    if line.startswith("GROQ_API_KEY="):
                        val = line.split("=", 1)[1].strip('"\'')
                        if val:
                            os.environ['GROQ_API_KEY'] = val
                            return val
        except Exception:
            pass
    return ''


async def transcribe_audio(audio_bytes: bytes, filename: str, content_type: str) -> dict:
    """
    Transcribe audio bytes using Groq's hosted Whisper API (whisper-large-v3-turbo).
    
    Returns dict shape:
    {"success": bool, "text": str, "error": str, "latency": float}
    """
    api_key = get_groq_api_key()
    if not api_key:
        logger.warning("GROQ_API_KEY is not set.")
        return {'success': False, 'text': '', 'error': 'GROQ_API_KEY is empty.', 'latency': 0.0}

    headers = {
        'Authorization': f'Bearer {api_key}',
        'User-Agent': '',
    }
    
    files = {
        'file': (filename or 'audio.webm', audio_bytes, content_type or 'audio/webm')
    }
    data = {
        'model': GROQ_STT_MODEL
    }

    try:
        t0 = asyncio.get_running_loop().time()
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.post(GROQ_STT_URL, headers=headers, files=files, data=data)
            if response.status_code == 429 or response.status_code >= 500:
                logger.warning(f"Groq STT API error {response.status_code}. Retrying in 1s...")
                await asyncio.sleep(1)
                response = await client.post(GROQ_STT_URL, headers=headers, files=files, data=data)
                
            response.raise_for_status()
            latency = asyncio.get_running_loop().time() - t0
            resp_data = response.json()
            text = resp_data.get('text', '')
            return {'success': True, 'text': text, 'error': '', 'latency': round(latency, 4)}
    except Exception as e:
        logger.error(f"Groq STT API error: {e}")
        return {'success': False, 'text': '', 'error': str(e), 'latency': 0.0}
