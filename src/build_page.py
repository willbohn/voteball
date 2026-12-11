"""Assemble dist/index.html (single page) and dist/seats.csv from template.html, engine.js, data.json."""
import os, shutil
H = os.path.dirname(os.path.abspath(__file__)); os.makedirs(os.path.join(H, "dist"), exist_ok=True)
t = open(os.path.join(H, "template.html")).read()
eng = open(os.path.join(H, "engine.js")).read().replace('if (typeof module !== "undefined") module.exports = VB;', "")
t = t.replace("/*ENGINE*/", eng).replace("/*DATA*/", open(os.path.join(H, "data.json")).read())
open(os.path.join(H, "dist/index.html"), "w").write(t)
shutil.copy(os.path.join(H, "seats.csv"), os.path.join(H, "dist/seats.csv"))
print(len(t))
