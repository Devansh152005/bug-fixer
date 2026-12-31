"""Understand font color requests, and check that the agent carried them out."""

from __future__ import annotations

import re
from typing import NamedTuple


# Selectors on the Patchwork page start with this; the others are on the basket site.
PATCHWORK = "patchwork:"
# Every selector that sets a text color on the Patchwork page.
PATCHWORK_SELECTORS = tuple(PATCHWORK + selector for selector in (
    ".brand", ".brand-mark", ".top-label", ".eyebrow", "h1", "h1 span", ".lede",
    ".loop-number", ".loop-flow", ".loop-flow i", ".loop-caption", "h2", ".live-pill",
    ".preview-actions p", ".button-primary", ".button-quiet", ".count-badge",
    ".empty-state", ".report-note", ".status-tag", ".report-explanation",
    ".case-list b", ".case-list small", ".case-note", ".log-panel summary",
    ".log-icon", ".log-hint", ".log-entry", ".log-entry pre", "footer", ".modal-help",
    ".close-button", ".field-label", "textarea", ".error-text", ".toast",
))

# Phrases that name a piece of text -> the CSS selectors for it.
# Phrases are tried in this order and each match is removed from the note, so
# "basket total" is never also read as "basket".
TEXT_TARGETS = (
    (r"spot it\W+mark it\W+let the agent fix it|patchwork (?:main )?(?:heading|headline|title)",
     (PATCHWORK + "h1", PATCHWORK + "h1 span")),
    (r"spot it(?:\W+mark it)?|mark it", (PATCHWORK + "h1",)),
    (r"let the agent fix it", (PATCHWORK + "h1 span",)),
    (r"patchwork footer", (PATCHWORK + "footer",)),
    (r"patchwork(?: (?:logo|brand|name))?", (PATCHWORK + ".brand",)),
    (r"recent reports", (PATCHWORK + "h2",)),
    (r"report a bug(?: button)?", (PATCHWORK + ".button-primary",)),
    (r"undo(?: last fix)?(?: button)?", (PATCHWORK + ".button-quiet",)),
    (r"fresh[- ]today|fresh label", (".fresh-label",)),
    (r"good week", (".welcome h1 em",)),
    (r"week,? made easy|welcome tag", (".welcome-tag",)),
    (r"basket total|cart total|total", (".basket-total", ".basket-total strong")),
    (r"your basket|(?:basket|cart) (?:heading|title)", (".basket-title h2",)),
    (r"badge|(?:basket|cart) count", (".cart-button span",)),
    (r"hide completed|filter", (".filter-toggle", ".filter-toggle.active")),
    (r"completed (?:item|product)s?(?: names?)?", (".completed .item-copy strong",)),
    (r"(?:item|product) (?:detail|description|seller)s?|sellers?", (".item-copy small",)),
    (r"(?:item|product)s?(?: names?)?",
     (".item-copy strong", ".completed .item-copy strong")),
    (r"quantity|quantities", (".quantity",)),
    (r"prices?", (".price",)),
    (r"offers?|10% off", (".offers",)),
    (r"(?:free )?delivery(?: (?:message|hint))?", (".basket-footer",)),
    (r"continue(?: button)?", (".basket-footer button",)),
    (r"footer", (".market-footer",)),
    (r"tagline|good things", (".shop-brand small",)),
    (r"logo|brand|shop name|corner market", (".shop-brand",)),
    (r"monday|date", (".section-kicker",)),
    (r"intro(?:duction)?|paragraph|subtitle|neighborhood favorites", (".welcome p",)),
    (r"(?:main |page )?(?:heading|headline|title)|little things",
     (".welcome h1", ".welcome h1 em")),
    (r"(?:basket|cart)(?: button)?", (".cart-button",)),
)
ALL_TEXT = re.compile(
    r"\b(?:all|every|whole|entire)\b(?: of)?(?: the)?(?: (?:page|patchwork|basket)(?:'s)?)* ?"
    r"(?:text|fonts?|words?|page|website|site)\b|\beverything\b"
)
DEMO_SELECTORS = (":root",) + tuple(dict.fromkeys(
    selector for _, group in TEXT_TARGETS for selector in group
    if not selector.startswith(PATCHWORK)
))
ALL_SELECTORS = DEMO_SELECTORS + PATCHWORK_SELECTORS

COLOR_NAMES = frozenset("""
aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue
blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk
crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki
darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen
darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue
dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite
gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki
lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan
lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen
lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen
magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen
mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream
mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid
palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum
powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown
seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen
steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow
yellowgreen
""".split())
SHADES = {"light", "dark", "pale", "bright", "deep", "medium"}
# A CSS color code, or a run of plain words that may contain a color name.
COLOR_TOKEN = re.compile(
    r"#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})(?![\w-])"
    r"|\b(?:rgb|hsl)a?\([\d\s.,%/]+\)"
    r"|[a-z]+"
)


class ColorRequest(NamedTuple):
    selectors: tuple[str, ...]
    color: str

    def on_demo(self) -> tuple[str, ...]:
        return tuple(s for s in self.selectors if not s.startswith(PATCHWORK))

    def on_patchwork(self) -> tuple[str, ...]:
        return tuple(
            s.removeprefix(PATCHWORK) for s in self.selectors if s.startswith(PATCHWORK)
        )


def mentions_color(note: str) -> bool:
    return bool(re.search(r"\bcolou?r", note.casefold()))


def parse_color_request(
    note: str, marked: tuple[str, ...] = ()
) -> ColorRequest | None:
    """Read which text should get which color, or None if either is unclear.

    `marked` holds the selectors of the text the user drew on. A drawing is more
    exact than words, because both pages have a heading and a footer. The words only
    win if they name the same text, such as a heading of which one part was circled.
    """
    color, text = requested_color(note)
    if color is None:
        return None
    if marked and re.search(r"\b(?:this|these)\b", text):
        return ColorRequest(marked, color)
    if ALL_TEXT.search(text):
        if "patchwork" in text:
            return ColorRequest(PATCHWORK_SELECTORS, color)
        if re.search(r"\b(?:basket|corner market|demo)\b", text):
            return ColorRequest(DEMO_SELECTORS, color)
        return ColorRequest(ALL_SELECTORS, color)
    selectors: list[str] = []
    for phrase, group in TEXT_TARGETS:
        text, count = re.subn(rf"\b(?:{phrase})\b", " , ", text)
        if count:
            selectors.extend(group)
    found = tuple(dict.fromkeys(selectors))
    if marked and not set(found) & set(marked):
        found = marked
    return ColorRequest(found, color) if found else None


def requested_color(note: str) -> tuple[str | None, str]:
    """Return the one color the note asks for, and the note without its colors."""
    # Early Grey is a product on the page, not a color.
    text = re.sub(r"\bearly gr[ea]y(?: tea)?", " ", note.casefold())
    if "background" in text or not re.search(
        r"\b(?:colou?r|change|make|turn|set|should be|want)", text
    ):
        return None, text

    colors = find_colors(text)
    if len({color for color, _, _ in colors}) > 1:
        # "Change the green heading to blue": the wanted color follows "to".
        colors = [
            item for item in colors
            if re.search(r"\b(?:to|into|should be)(?: be)?(?: an?)?\s*$", text[:item[1]])
        ]
    if len({color for color, _, _ in colors}) != 1:
        return None, text
    for _, start, end in reversed(colors):
        text = text[:start] + " , " + text[end:]
    return colors[0][0], text


def find_colors(text: str) -> list[tuple[str, int, int]]:
    """Return (CSS color, start, end) for each color; "dark blue" is darkblue."""
    tokens = list(COLOR_TOKEN.finditer(text))
    found = []
    index = 0
    while index < len(tokens):
        token = tokens[index]
        size = 1
        color = None
        if not token.group().isalpha():
            color = token.group()
        else:
            for size in (4, 3, 2, 1):
                group = tokens[index:index + size]
                phrase = text[token.start():group[-1].end()]
                name = re.sub(r"[ -]", "", phrase)
                if len(group) == size and name in COLOR_NAMES:
                    color = name
                    break
        if color:
            # CSS has no "light red", and "not red" or "red or blue" doesn't say
            # what is wanted. Ask instead of guessing.
            if (index and tokens[index - 1].group() in SHADES) or re.search(
                r"(?:\bnot|n['’]t)(?: be)?\s*$|\bor\s*$", text[:token.start()]
            ):
                color = "unclear"
            found.append((color, token.start(), tokens[index + size - 1].end()))
        index += size
    if any(color == "unclear" for color, _, _ in found):
        return []
    return found


def judge_color_change(
    request: ColorRequest, before: str, after: str
) -> tuple[bool, str]:
    """Accept only the requested color, on the requested text, and nothing else."""
    old, new = css_declarations(before), css_declarations(after)
    wanted = {("", selector, "color") for selector in request.selectors}
    wrong = [
        selector for selector in request.selectors
        if squash(new.get(("", selector, "color"), "")) != squash(request.color)
    ]
    if wrong:
        return False, (
            f"The agent changed the code, but {', '.join(wrong)} did not get the "
            f"font color {request.color}, so the change was discarded."
        )
    if any(
        old.get(key) != new.get(key) for key in (old.keys() | new.keys()) - wanted
    ):
        return False, (
            "The agent changed more than the requested font color, "
            "so the change was discarded."
        )
    return True, (
        f"Verified: the font color is now {request.color} for "
        f"{', '.join(request.selectors)}, and no other style changed."
    )


def squash(value: str) -> str:
    return re.sub(r"\s+", "", value).casefold()


def css_declarations(css: str, context: str = "") -> dict[tuple[str, str, str], str]:
    """Map (media query, selector, property) to its value; later rules win."""
    css = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    result: dict[tuple[str, str, str], str] = {}
    position = 0
    while (opening := css.find("{", position)) != -1:
        header = " ".join(css[position:opening].split())
        depth, closing = 1, opening + 1
        while closing < len(css) and depth:
            depth += {"{": 1, "}": -1}.get(css[closing], 0)
            closing += 1
        body = css[opening + 1:closing - 1 if not depth else closing]
        position = closing
        if "{" in body:
            result.update(css_declarations(body, f"{context}{header}"))
            continue
        for declaration in body.split(";"):
            name, separator, value = declaration.partition(":")
            if not separator:
                continue
            for selector in header.split(","):
                key = (context, selector.strip(), name.strip().casefold())
                result[key] = " ".join(value.split())
    # Keep trailing text so stray, broken CSS counts as a change.
    if css[position:].strip():
        result[(context, "", "")] = css[position:].strip()
    return result
