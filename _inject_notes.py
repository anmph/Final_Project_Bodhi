"""Reliable notes injection: unpack pptx, write notesSlide XML for the 5
target slides, repack. Uses the same XML shape as the existing notes slides.
"""
import os, re, shutil, subprocess, zipfile, json
from xml.sax.saxutils import escape

OUT  = "/sessions/trusting-sharp-fermat/mnt/outputs"
SRC  = f"{OUT}/bodhi_v4.pptx"
WORK = f"{OUT}/_unpack"
DST  = f"{OUT}/bodhi_v4_final.pptx"

# Speaker notes — keyed by 1-based slide index in the FINAL deck
NOTES = {
    6:  """Slide 5 showed how a single chat works. This slide shows what happens between chats — the part that turns Bodhi from a tool into a companion.

Three steps. First, after every conversation, a small background pass with Claude Haiku reads the session and tags it — what topic came up, what mood you were in: peace, doubt, grief, curiosity. Cheap, fast, and the user never sees it.

Second, those tags fold into a journey profile. Recurring themes, scriptures you've returned to, your streak — a quiet record of where your practice has been.

Third, that profile shapes the next conversation. The system prompt for the next chat is built around what Bodhi already knows about you, so it greets you knowing what you've been carrying.

The arrow at the bottom is the point of the slide: each chat updates the profile, the next chat is shaped by it. That's the flywheel — and it's the thing Headspace and ChatGPT don't do.""",

    7:  """This is the feature I'm most proud of, and the one that surprises people most.

The user uploads a photo — a Buddha statue from a temple visit, a symbol on a temple wall, a figure in a museum. The image goes to Claude Vision, which identifies the figure, the posture, and the stylistic period. A short system prompt tells Claude to answer in plain, respectful language, and Bodhi returns the result you see on the left: name, tradition, mudrā, and a one-line gloss of what the figure represents.

The example on the screen is a standing Buddha from Gandhāra — Mahāyāna, first to fourth century, forming the abhayamudrā, the gesture of fearlessness.

Why does this matter? Buddhist art is everywhere — in temples, on altars, in friends' homes — and most beginners don't know what they're looking at. Identify closes that gap in one tap. And it's one of four ways Bodhi uses Claude — chat, vision, classification, personalization — all from the same model family.""",

    8:  """A quick look under the hood, then we'll move to what's next.

Three columns: frontend, the brain, data.

The frontend is a fairly standard Next.js 14 app — server actions, Tailwind for the calm visual style, NextAuth for Google sign-in.

The brain is Claude, four ways. Sonnet 4 runs the streaming chat with tools. Haiku runs the background mood classifier — cheap and fast. Vision powers Identify. And Tavily handles live web search for centers, books, and teachers.

Data is small but deliberate. MongoDB for chats, prayers, and streaks. The scripture corpus is a curated JSON file — thirty-plus canonical texts, with a TF-IDF index in memory so retrieval is instant. And the Reddit dataset of three thousand six hundred posts — two hundred classified by Claude — is what shaped the four needs we saw on slide two.

The point of the slide is the line at the bottom: this isn't a giant system. It's one Next.js app, one Mongo cluster, and Claude as the spine. Built for a course, but real software.""",

    9:  """So where does Bodhi go from here? Four moves to take it past a class project, each tied to a feature already in the app.

First, voice-based chat. Hands-free conversation — speak to Bodhi during a walk or before sitting; spoken replies for guided practice. The chat surface is already there; this just adds a voice layer.

Second, real community. Today the prayer wall is a quiet intentions board. The next step is verified sanghas, replies, and live group sits with real practitioners — turning a wall into a small congregation.

Third, more languages. Vietnamese, Chinese, Thai first — bringing Bodhi closer to where the tradition actually lives. The model already speaks them; the corpus and UI need to follow.

Fourth, semantic retrieval. Replace TF-IDF with embeddings, add re-ranking, and link citations straight into the scripture reader so a quote in chat opens the exact passage in context.

Each of these maps to a surface I've already shown you. None requires rebuilding from scratch.""",

    10: """I'll close with the verse the project is built around — the first line of the Dhammapada, which is the foundational verse of Theravāda Buddhism.

"Mind is the forerunner of all things. Mind is chief; mind-made are they."

That's the premise of every feature in Bodhi. The classifier reads what mind brings to a session. The personalization carries that forward. The chat answers it. The scripture grounds it. Even the Identify feature — naming what the eye sees — is mind-work.

Thank you for listening. I'm happy to answer any questions, and I'd love to walk through a live demo if there's time.""",
}

# ---------------------------------------------------------------------------
# 1) Unpack the source
if os.path.exists(WORK):
    shutil.rmtree(WORK)
os.makedirs(WORK, exist_ok=True)
with zipfile.ZipFile(SRC, "r") as zf:
    zf.extractall(WORK)

# 2) Read the slide-id list to know slide order
import xml.etree.ElementTree as ET
ET.register_namespace("p", "http://schemas.openxmlformats.org/presentationml/2006/main")
ET.register_namespace("r", "http://schemas.openxmlformats.org/officeDocument/2006/relationships")
ET.register_namespace("a", "http://schemas.openxmlformats.org/drawingml/2006/main")

# Map the FINAL slide order (index 1..N) to slide_xml filename via the
# presentation rels and sldIdLst order.
pres_rels = ET.parse(f"{WORK}/ppt/_rels/presentation.xml.rels").getroot()
rid_to_target = {r.attrib["Id"]: r.attrib["Target"] for r in pres_rels}
pres = ET.parse(f"{WORK}/ppt/presentation.xml").getroot()
ns_p = "{http://schemas.openxmlformats.org/presentationml/2006/main}"
ns_r = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
sldId_list = pres.find(f"{ns_p}sldIdLst")
final_order = [s.attrib[f"{ns_r}id"] for s in sldId_list.findall(f"{ns_p}sldId")]
# rid -> slide filename ("slides/slideN.xml")
slide_targets = [rid_to_target[rid] for rid in final_order]
print("Order:", slide_targets)

# 3) For each target slide, build its notes XML and link it
def build_notes_xml(text, slidenum):
    body_paras = []
    for line in text.split("\n"):
        if line.strip() == "":
            body_paras.append('          <a:p>\n            <a:endParaRPr lang="en-US" dirty="0"/>\n          </a:p>')
        else:
            body_paras.append(
                "          <a:p>\n"
                "            <a:r>\n"
                '              <a:rPr lang="en-US" dirty="0"/>\n'
                f"              <a:t>{escape(line)}</a:t>\n"
                "            </a:r>\n"
                "          </a:p>"
            )
    body_paras.append('          <a:p>\n            <a:endParaRPr lang="en-US" dirty="0"/>\n          </a:p>')
    body = "\n".join(body_paras)
    return f"""<?xml version="1.0" encoding="utf-8"?>
<p:notes xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:nvGrpSpPr>
        <p:cNvPr id="1" name=""/>
        <p:cNvGrpSpPr/>
        <p:nvPr/>
      </p:nvGrpSpPr>
      <p:grpSpPr>
        <a:xfrm>
          <a:off x="0" y="0"/>
          <a:ext cx="0" cy="0"/>
          <a:chOff x="0" y="0"/>
          <a:chExt cx="0" cy="0"/>
        </a:xfrm>
      </p:grpSpPr>
      <p:sp>
        <p:nvSpPr>
          <p:cNvPr id="2" name="Slide Image Placeholder 1"/>
          <p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr>
          <p:nvPr><p:ph type="sldImg"/></p:nvPr>
        </p:nvSpPr>
        <p:spPr/>
      </p:sp>
      <p:sp>
        <p:nvSpPr>
          <p:cNvPr id="3" name="Notes Placeholder 2"/>
          <p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr>
          <p:nvPr><p:ph type="body" idx="1"/></p:nvPr>
        </p:nvSpPr>
        <p:spPr/>
        <p:txBody>
          <a:bodyPr/>
          <a:lstStyle/>
{body}
        </p:txBody>
      </p:sp>
      <p:sp>
        <p:nvSpPr>
          <p:cNvPr id="4" name="Slide Number Placeholder 3"/>
          <p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr>
          <p:nvPr><p:ph type="sldNum" sz="quarter" idx="10"/></p:nvPr>
        </p:nvSpPr>
        <p:spPr/>
        <p:txBody>
          <a:bodyPr/>
          <a:lstStyle/>
          <a:p>
            <a:fld id="{{F7021451-1387-4CA6-816F-3879F97B5CBC}}" type="slidenum">
              <a:rPr lang="en-US"/>
              <a:t>{slidenum}</a:t>
            </a:fld>
            <a:endParaRPr lang="en-US"/>
          </a:p>
        </p:txBody>
      </p:sp>
    </p:spTree>
    <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
  </p:cSld>
</p:notes>
"""

def slide_filename_to_notes_filename(slide_target):
    # "slides/slideN.xml" -> "notesSlide{N}.xml"
    m = re.search(r"slide(\d+)\.xml$", slide_target)
    return f"notesSlide{m.group(1)}.xml"

# Read [Content_Types].xml so we can register new notesSlide parts
ct_path = f"{WORK}/[Content_Types].xml"
ct = open(ct_path).read()

# 4) Walk the target slides in FINAL order and write notes
for final_idx, target in enumerate(slide_targets, start=1):
    if final_idx not in NOTES:
        continue
    slide_xml_path = f"{WORK}/ppt/{target}"
    slide_dir = os.path.dirname(slide_xml_path)
    slide_basename = os.path.basename(target)         # "slideN.xml"
    notes_basename = slide_filename_to_notes_filename(target)  # "notesSlideN.xml"
    notes_path = f"{WORK}/ppt/notesSlides/{notes_basename}"

    # write the notes XML
    os.makedirs(f"{WORK}/ppt/notesSlides", exist_ok=True)
    with open(notes_path, "w", encoding="utf-8") as f:
        f.write(build_notes_xml(NOTES[final_idx], final_idx))

    # write/update the slide -> notes rels
    slide_rels_dir  = f"{WORK}/ppt/slides/_rels"
    slide_rels_path = f"{slide_rels_dir}/{slide_basename}.rels"
    if os.path.exists(slide_rels_path):
        rels_content = open(slide_rels_path).read()
        if "notesSlide" not in rels_content:
            rels_content = rels_content.replace(
                "</Relationships>",
                f'<Relationship Id="rId99" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide" Target="../notesSlides/{notes_basename}"/></Relationships>'
            )
            open(slide_rels_path, "w").write(rels_content)
    else:
        os.makedirs(slide_rels_dir, exist_ok=True)
        rels_content = f'''<?xml version="1.0" encoding="utf-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
  <Relationship Id="rId99" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide" Target="../notesSlides/{notes_basename}"/>
</Relationships>'''
        open(slide_rels_path, "w").write(rels_content)

    # write the notesSlide -> notesMaster + slide rels
    notes_rels_dir  = f"{WORK}/ppt/notesSlides/_rels"
    os.makedirs(notes_rels_dir, exist_ok=True)
    notes_rels_path = f"{notes_rels_dir}/{notes_basename}.rels"
    notes_rels = f'''<?xml version="1.0" encoding="utf-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="../slides/{slide_basename}"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesMaster" Target="../notesMasters/notesMaster1.xml"/>
</Relationships>'''
    open(notes_rels_path, "w").write(notes_rels)

    # ensure Content_Types contains an Override for the notes slide
    override_part = f"/ppt/notesSlides/{notes_basename}"
    if override_part not in ct:
        ct = ct.replace(
            "</Types>",
            f'<Override PartName="{override_part}" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/></Types>'
        )

    print(f"  wrote notes for final slide {final_idx} -> {notes_basename}")

with open(ct_path, "w") as f:
    f.write(ct)

# 5) Repack (zip)
if os.path.exists(DST):
    os.remove(DST)
with zipfile.ZipFile(DST, "w", zipfile.ZIP_DEFLATED) as zf:
    for root, _, files in os.walk(WORK):
        for fn in files:
            full = os.path.join(root, fn)
            rel = os.path.relpath(full, WORK).replace(os.sep, "/")
            zf.write(full, rel)

print("Saved:", DST)
