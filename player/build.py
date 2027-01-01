"""Puts the page, its fonts and its scripts into one file: python3 player/build.py"""
import base64
from pathlib import Path
H=Path(__file__).parent; R=lambda f:(H/f).read_text()
font=lambda n,f,w:"@font-face{font-family:'%s';font-weight:%s;font-display:block;src:url(data:font/woff2;base64,%s) format('woff2')}"%(n,w,base64.b64encode((H/"fonts"/f).read_bytes()).decode())
lib="\n".join(R(f) for f in("plan.js","music.js","empties.js","real.js","from-analysis.js","suggest.js")); js="\n".join(R(f) for f in("engine.js","draw.js","fixes.js","mine.js","pick.js","track.js","app.js"))
assert "</script" not in lib+js
page=R("page.html").replace("/*FONTS*/",font("Bricolage Grotesque","bricolage.woff2","700 800")+font("Instrument Sans","instrument.woff2","400 700")).replace("/*CSS*/",R("screen.css")+R("track.css")).replace("/*LIB*/",lib).replace("/*JS*/",js).replace("<!--MARK-->",(H.parent/"assets"/"mark-on-dark.svg").read_text().strip()).replace("/*ICON*/",base64.b64encode((H.parent/"assets"/"icon.svg").read_bytes()).decode())
(H/"mix-n-match.html").write_text(page); print(len(page)//1024,"KB")
