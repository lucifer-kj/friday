import re
import logging

logger = logging.getLogger(__name__)

CODE_BLOCK_RE = re.compile(r'```[\s\S]*?```')
INLINE_CODE_RE = re.compile(r'`([^`]+)`')
LINK_RE = re.compile(r'\[([^\]]+)\]\([^)]+\)')
BOLD_RE = re.compile(r'\*\*([^*]+)\*\*|__([^_]+)__')
ITALIC_RE = re.compile(r'\*([^*]+)\*')
STRAY_ASTERISK_RE = re.compile(r'\*')
HEADING_RE = re.compile(r'^\s*#+\s*', re.MULTILINE)
HTML_RE = re.compile(r'<[^>]+>')
PLUS_RE = re.compile(r'(?<=\s|\d)\+(?=\s|\d)')
EQUALS_RE = re.compile(r'(?<=\s|\d)=(?=\s|\d)')
PERCENT_RE = re.compile(r'(?<=\s|\d)%(?=\s|\d)')
BULLET_RE = re.compile(r'^\s*[-*+]\s+', re.MULTILINE)
NUM_LIST_RE = re.compile(r'^\s*\d+\.\s+', re.MULTILINE)
WS_RE = re.compile(r'\s+')

def clean_for_speech(text: str) -> str:
    if not text:
        return ""
        
    text = CODE_BLOCK_RE.sub(' code block omitted ', text)
    text = INLINE_CODE_RE.sub(r'\1', text)
    text = LINK_RE.sub(r'\1', text)
    
    def bold_repl(m):
        return m.group(1) if m.group(1) else m.group(2)
    text = BOLD_RE.sub(bold_repl, text)
    
    text = ITALIC_RE.sub(r'\1', text)
    text = STRAY_ASTERISK_RE.sub('', text)
    text = HEADING_RE.sub('', text)
    text = HTML_RE.sub('', text)
    
    text = PLUS_RE.sub(' plus ', text)
    text = EQUALS_RE.sub(' equals ', text)
    text = PERCENT_RE.sub(' percent ', text)
    
    text = BULLET_RE.sub('', text)
    text = NUM_LIST_RE.sub('', text)
    
    text = WS_RE.sub(' ', text)
    
    return text.strip()
