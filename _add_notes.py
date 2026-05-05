"""Add speaker notes to the 3 new slides and to the previously-empty
What's-Next and Thank-You slides. Existing notes on slides 1-5 are kept."""

from pptx import Presentation

PATH = "/sessions/trusting-sharp-fermat/mnt/outputs/bodhi_v4.pptx"

NOTES = {
    # 1-indexed in final order
    6:  # NEW - Personalization & Memory
"""Slide 5 showed how a single chat works. This slide shows what happens between chats — the part that turns Bodhi from a tool into a companion.

Three steps. First, after every conversation, a small background pass with Claude Haiku reads the session and tags it — what topic came up, what mood you were in: peace, doubt, grief, curiosity. Cheap, fast, and the user never sees it.

Second, those tags fold into a journey profile. Recurring themes, scriptures you've returned to, your streak — a quiet record of where your practice has been.

Third, that profile shapes the next conversation. The system prompt for the next chat is built around what Bodhi already knows about you, so it greets you knowing what you've been carrying.

The arrow at the bottom is the point of the slide: each chat updates the profile, the next chat is shaped by it. That's the flywheel — and it's the thing Headspace and ChatGPT don't do.""",

    7:  # NEW - Vision / Identify
"""This is the feature I'm most proud of, and the one that surprises people most.

The user uploads a photo — a Buddha statue from a temple visit, a symbol on a temple wall, a figure in a museum. The image goes to Claude Vision, which identifies the figure, the posture, and the stylistic period. A short system prompt tells Claude to answer in plain, respectful language, and Bodhi returns the result you see on the left: name, tradition, mudrā, and a one-line gloss of what the figure represents.

The example on the screen is a standing Buddha from Gandhāra — Mahāyāna, first to fourth century, forming the abhayamudrā, the gesture of fearlessness.

Why does this matter? Buddhist art is everywhere — in temples, on altars, in friends' homes — and most beginners don't know what they're looking at. Identify closes that gap in one tap. And it's one of four ways Bodhi uses Claude — chat, vision, classification, personalization — all from the same model family.""",

    8:  # NEW - Tech stack
"""A quick look under the hood, then we'll move to what's next.

Three columns: frontend, the brain, data.

The frontend is a fairly standard Next.js 14 app — server actions, Tailwind for the calm visual style, NextAuth for Google sign-in.

The brain is Claude, four ways. Sonnet 4 runs the streaming chat with tools. Haiku runs the background mood classifier — cheap and fast. Vision powers Identify. And Tavily handles live web search for centers, books, and teachers.

Data is small but deliberate. MongoDB for chats, prayers, and streaks. The scripture corpus is a curated JSON file — thirty-plus canonical texts, with a TF-IDF index in memory so retrieval is instant. And the Reddit dataset of three thousand six hundred posts — two hundred classified by Claude — is what shaped the four needs we saw on slide two.

The point of the slide is the line at the bottom: this isn't a giant system. It's one Next.js app, one Mongo cluster, and Claude as the spine. Built for a course, but real software.""",

    9:  # EXISTING - What's Next (was empty)
"""So where does Bodhi go from here? Four moves to take it past a class project, each tied to a feature already in the app.

First, voice-based chat. Hands-free conversation — speak to Bodhi during a walk or before sitting; spoken replies for guided practice. The chat surface is already there; this just adds a voice layer.

Second, real community. Today the prayer wall is a quiet intentions board. The next step is verified sanghas, replies, and live group sits with real practitioners — turning a wall into a small congregation.

Third, more languages. Vietnamese, Chinese, Thai first — bringing Bodhi closer to where the tradition actually lives. The model already speaks them; the corpus and UI need to follow.

Fourth, semantic retrieval. Replace TF-IDF with embeddings, add re-ranking, and link citations straight into the scripture reader so a quote in chat opens the exact passage in context.

Each of these maps to a surface I've already shown you. None requires rebuilding from scratch.""",

    10:  # EXISTING - Thank you (was empty)
"""I'll close with the verse the project is built around — the first line of the Dhammapada, which is the foundational verse of Theravāda Buddhism.

"Mind is the forerunner of all things. Mind is chief; mind-made are they."

That's the premise of every feature in Bodhi. The classifier reads what mind brings to a session. The personalization carries that forward. The chat answers it. The scripture grounds it. Even the Identify feature — naming what the eye sees — is mind-work.

Thank you for listening. I'm happy to answer any questions, and I'd love to walk through a live demo if there's time.""",
}

from lxml import etree

NS = {
    'a': 'http://schemas.openxmlformats.org/drawingml/2006/main',
    'p': 'http://schemas.openxmlformats.org/presentationml/2006/main',
    'r': 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
}

def set_notes(slide, text):
    # Force creation of the notes slide
    notes = slide.notes_slide
    tf = notes.notes_text_frame
    if tf is not None:
        tf.text = text
        return
    # Find the body placeholder (idx=1) on the notes slide and inject a txBody
    spTree = notes.element.find(f"{{{NS['p']}}}cSld/{{{NS['p']}}}spTree")
    body_sp = None
    for sp in spTree.findall(f"{{{NS['p']}}}sp"):
        ph = sp.find(f".//{{{NS['p']}}}ph")
        if ph is not None and ph.get("type") == "body":
            body_sp = sp; break
    if body_sp is None:
        # create a minimal body placeholder
        sp_xml = f"""
<p:sp xmlns:p="{NS['p']}" xmlns:a="{NS['a']}">
  <p:nvSpPr>
    <p:cNvPr id="100" name="Notes Placeholder 1"/>
    <p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr>
    <p:nvPr><p:ph type="body" idx="1"/></p:nvPr>
  </p:nvSpPr>
  <p:spPr/>
  <p:txBody><a:bodyPr/><a:lstStyle/><a:p/></p:txBody>
</p:sp>"""
        body_sp = etree.fromstring(sp_xml)
        spTree.append(body_sp)
    txBody = body_sp.find(f"{{{NS['p']}}}txBody")
    # clear existing paragraphs, then add one paragraph per line
    for p in list(txBody.findall(f"{{{NS['a']}}}p")):
        txBody.remove(p)
    for line in text.split("\n"):
        p = etree.SubElement(txBody, f"{{{NS['a']}}}p")
        if line.strip():
            r = etree.SubElement(p, f"{{{NS['a']}}}r")
            etree.SubElement(r, f"{{{NS['a']}}}rPr", lang="en-US", dirty="0")
            t = etree.SubElement(r, f"{{{NS['a']}}}t")
            t.text = line

prs = Presentation(PATH)
for idx, note_text in NOTES.items():
    set_notes(prs.slides[idx - 1], note_text)

prs.save(PATH)
print("Notes written for slides:", sorted(NOTES.keys()))
print("Final slide count:", len(prs.slides))
