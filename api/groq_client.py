import os
import json
import random
import logging
import asyncio
import httpx
from typing import AsyncGenerator

logger = logging.getLogger(__name__)

GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions'
GROQ_MODEL = 'llama-3.3-70b-versatile'

VOCAL_FILLERS: list[str] = [
    "Right away, sir. Analyzing that now.",
    "One moment, boss. Processing those calculations.",
    "Working on that for you now, sir.",
    "Right on it, sir. Computing the solution."
]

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

def get_random_vocal_filler() -> str:
    return random.choice(VOCAL_FILLERS)

async def query_groq(system_prompt: str, user_prompt: str) -> dict:
    api_key = get_groq_api_key()
    if not api_key:
        logger.warning("GROQ_API_KEY is not set.")
        return {'success': False, 'content': '', 'error': 'GROQ_API_KEY is empty.', 'latency': 0.0}

    headers = {
        'Authorization': f'Bearer {api_key}',
        'Content-Type': 'application/json',
        'User-Agent': '',
    }
    
    payload = {
        'model': GROQ_MODEL,
        'messages': [
            {'role': 'system', 'content': system_prompt},
            {'role': 'user', 'content': user_prompt}
        ],
        'temperature': 0.2,
        'max_tokens': 256
    }
    
    try:
        t0 = asyncio.get_running_loop().time()
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.post(GROQ_API_URL, headers=headers, json=payload)
            if response.status_code == 429 or response.status_code >= 500:
                logger.warning(f"Groq API error {response.status_code}. Retrying in 1s...")
                await asyncio.sleep(1)
                response = await client.post(GROQ_API_URL, headers=headers, json=payload)
                
            response.raise_for_status()
            latency = asyncio.get_running_loop().time() - t0
            data = response.json()
            content = data.get('choices', [{}])[0].get('message', {}).get('content', '')
            return {'success': True, 'content': content, 'error': '', 'latency': latency}
    except Exception as e:
        logger.error(f"Groq API error: {e}")
        return {'success': False, 'content': '', 'error': str(e), 'latency': 0.0}

async def stream_groq(system_prompt: str, user_prompt: str) -> AsyncGenerator[str, None]:
    api_key = get_groq_api_key()
    if not api_key:
        logger.warning("GROQ_API_KEY is not set.")
        return

    headers = {
        'Authorization': f'Bearer {api_key}',
        'Content-Type': 'application/json',
        'User-Agent': '',
    }
    
    payload = {
        'model': GROQ_MODEL,
        'messages': [
            {'role': 'system', 'content': system_prompt},
            {'role': 'user', 'content': user_prompt}
        ],
        'temperature': 0.2,
        'max_tokens': 256,
        'stream': True
    }
    
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            async with client.stream('POST', GROQ_API_URL, headers=headers, json=payload) as response:
                response.raise_for_status()
                async for line in response.aiter_lines():
                    if not line or not line.startswith('data: '):
                        continue
                    
                    data_str = line[6:]
                    if data_str == '[DONE]':
                        break
                        
                    try:
                        chunk = json.loads(data_str)
                        delta = chunk.get('choices', [{}])[0].get('delta', {})
                        content = delta.get('content', '')
                        if content:
                            yield content
                    except json.JSONDecodeError:
                        continue
    except asyncio.CancelledError:
        logger.info("[Groq Stream Aborted] In-flight HTTP request cancelled by user interruption.")
        raise
    except Exception as e:
        logger.error(f"Groq stream error: {e}")
