"""Run only after confirming all public copy and legal/booking readiness. Creates a separate publish folder."""
import argparse, shutil, re, json, html
from pathlib import Path
from urllib.parse import urlsplit
p=argparse.ArgumentParser(); p.add_argument('--url',required=True); p.add_argument('--booking',required=True); p.add_argument('--confirm',action='store_true',required=True); a=p.parse_args()
for u in (a.url,a.booking):
 if urlsplit(u).scheme!='https' or not urlsplit(u).netloc or any(c in u for c in '<>"\' '): p.error('Use valid HTTPS URLs')
root=Path(__file__).resolve().parent; out=root.parent/'Tissue_Theory_Publish'; out.mkdir(exist_ok=True); base=a.url.rstrip('/')
shutil.copytree(root/'assets',out/'assets',dirs_exist_ok=True); (out/'.nojekyll').touch()
for f in root.glob('*.html'):
 s=f.read_text(); canonical=base+'/'+('' if f.name=='index.html' else f.name)
 s=s.replace('<meta name="robots" content="noindex,nofollow">','<meta name="robots" content="index,follow">').replace('<!-- canonical added by publish script -->',f'<link rel="canonical" href="{html.escape(canonical,quote=True)}"><meta property="og:url" content="{html.escape(canonical,quote=True)}">')
 s=re.sub(r'<div class="preview" data-preview>.*?</div>','',s)
 s=s.replace('<!-- BOOKING_LINK -->',f'<a class="btn" href="{html.escape(a.booking,quote=True)}">Book a session</a>')
 s=s.replace('Booking is not yet open. Confirmed contact details and the appointment link will appear here before launch.','Use the booking link below to view available appointments.')
 if f.name=='index.html':
  schema={'@context':'https://schema.org','@type':'Organization','name':'The Tissue Theory','url':base+'/', 'logo':base+'/assets/logo.webp'}
  s=s.replace('</head>','<script type="application/ld+json">'+json.dumps(schema)+'</script></head>')
 (out/f.name).write_text(s)
(out/'sitemap.xml').write_text((root/'sitemap.xml.template').read_text().replace('{{SITE_URL}}',html.escape(base)))
(out/'robots.txt').write_text('User-agent: *\nDisallow:\nSitemap: '+base+'/sitemap.xml\n')
print('Publish directory:',out,'— review all copy again before uploading.')
