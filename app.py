import re
import time
import urllib.request
import xml.etree.ElementTree as ET
from flask import Flask, jsonify, render_template, request
from html.parser import HTMLParser

app = Flask(__name__)

# Simple in-memory cache
# Format: { "data": [...], "timestamp": 123456789 }
feed_cache = {}
CACHE_DURATION_SECS = 300 # 5 minutes

class HTMLTextExtractor(HTMLParser):
    def __init__(self):
        super().__init__()
        self.result = []
        
    def handle_data(self, d):
        self.result.append(d)
        
    def get_text(self):
        return "".join(self.result).strip()

def extract_text_from_html(html_content):
    if not html_content:
        return ""
    try:
        extractor = HTMLTextExtractor()
        extractor.feed(html_content)
        text = extractor.get_text()
        # Clean up double spaces, newlines, etc.
        return re.sub(r'\s+', ' ', text)
    except Exception:
        # Fallback to simple regex if HTML parser fails
        clean = re.sub(r'<[^>]+>', '', html_content)
        return re.sub(r'\s+', ' ', clean).strip()

def parse_content(html_content):
    if not html_content:
        return []
    
    # Each entry content contains one or more <h3>Type</h3> and body elements.
    # We find all h3 tags and split the HTML content by them.
    pattern = r'<h3>(.*?)</h3>'
    parts = re.split(pattern, html_content)
    
    updates = []
    # If there are h3 tags, parts will be of form:
    # [text_before_first_h3, type_1, body_1, type_2, body_2, ...]
    if len(parts) > 1:
        # If there's text before the first <h3>, we ignore it if it's empty/whitespace.
        # Otherwise we can treat it as a general intro.
        intro = parts[0].strip()
        if intro:
            updates.append({
                "type": "General",
                "html": intro,
                "text": extract_text_from_html(intro)
            })
            
        for i in range(1, len(parts), 2):
            update_type = parts[i].strip()
            update_body_html = parts[i+1].strip() if i+1 < len(parts) else ""
            
            # Clean up the body html slightly (remove trailing whitespace or newlines)
            updates.append({
                "type": update_type,
                "html": update_body_html,
                "text": extract_text_from_html(update_body_html)
            })
    else:
        # No <h3> tags found, treat the entire content as a single update
        text_content = extract_text_from_html(html_content)
        updates.append({
            "type": "General",
            "html": html_content,
            "text": text_content
        })
        
    return updates

def fetch_and_parse_feed():
    url = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
    req = urllib.request.Request(
        url, 
        headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AntigravityReleaseNotesReader/1.0'}
    )
    
    with urllib.request.urlopen(req) as response:
        xml_data = response.read()
        
    root = ET.fromstring(xml_data)
    # The atom namespace
    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    
    entries = []
    for entry in root.findall('atom:entry', ns):
        title = entry.find('atom:title', ns).text
        updated = entry.find('atom:updated', ns).text
        
        link_elem = entry.find("atom:link[@rel='alternate']", ns)
        href = link_elem.attrib.get('href') if link_elem is not None else ""
        
        content_elem = entry.find('atom:content', ns)
        content_html = content_elem.text if content_elem is not None else ""
        
        parsed_updates = parse_content(content_html)
        
        entries.append({
            "date": title,         # Title represents the date in this feed (e.g. "June 16, 2026")
            "updated": updated,     # ISO timestamp
            "href": href,           # Direct anchor link to release notes page
            "updates": parsed_updates
        })
        
    return entries

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/release-notes')
def get_release_notes():
    bypass_cache = request.args.get('refresh', 'false').lower() == 'true'
    current_time = time.time()
    
    # Serve from cache if valid and not bypassing
    if not bypass_cache and 'data' in feed_cache:
        if current_time - feed_cache['timestamp'] < CACHE_DURATION_SECS:
            return jsonify({
                "source": "cache",
                "last_updated": feed_cache['timestamp'],
                "data": feed_cache['data']
            })
            
    try:
        data = fetch_and_parse_feed()
        feed_cache['data'] = data
        feed_cache['timestamp'] = current_time
        return jsonify({
            "source": "live",
            "last_updated": current_time,
            "data": data
        })
    except Exception as e:
        # If live fetch fails, fallback to cache if available
        if 'data' in feed_cache:
            return jsonify({
                "source": "cache_fallback",
                "last_updated": feed_cache['timestamp'],
                "error": str(e),
                "data": feed_cache['data']
            })
        return jsonify({"error": str(e)}), 500

if __name__ == '__main__':
    # Run the application on localhost port 5000
    app.run(debug=True, host='127.0.0.1', port=5000)
