#!/usr/bin/env python3
"""
Unlockt Lead Hunter Studio — Styled Excel (.xlsx) & Interactive Visual PDF Exporter

Supports two modes:
  1. --mode excel : 3-sheet styled openpyxl workbook
       - Executive Summary (KPIs, breakdowns, BarChart)
       - Selected Leads (AutoFilter, freeze header, HYPERLINK cells, Fit Score heatmap)
       - Outreach Tracker (Campaign queue with Excel dropdown DataValidation)
  2. --mode pdf   : Luxury A4 Landscape interactive PDF via Playwright Chrome + Pillow + PyMuPDF
       - Cover & Executive KPIs
       - Visual Prospect Dossiers (with local vault sample thumbnails + optional live website/IG screenshots)
       - Full Clickable Prospect Directory & Outbound Pitch Book
       - Sidebar TOC Bookmarks & safe PyMuPDF links
"""

import argparse
import base64
import html
import io
import json
import os
import re
import sys
import tempfile
from collections import Counter
from datetime import datetime
from urllib.parse import quote

from PIL import Image


CHROME_EXE_CANDIDATES = [
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
]


def safe_str(val, default=""):
    if val is None:
        return default
    return str(val).strip()


def digits_only(val):
    return re.sub(r"[^\d]", "", safe_str(val))


def load_payload(input_path):
    with open(input_path, "r", encoding="utf-8") as f:
        data = json.load(f)
    if isinstance(data, list):
        return {"title": "Lead Hunter Prospect Export", "leads": data, "meta": {}}
    return {
        "title": safe_str(data.get("title"), "VOXO Lead Hunter Portfolio"),
        "leads": list(data.get("leads") or []),
        "meta": dict(data.get("meta") or {}),
    }


def export_excel(payload, output_path):
    import openpyxl
    from openpyxl.chart import BarChart, Reference
    from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
    from openpyxl.utils import get_column_letter
    from openpyxl.worksheet.datavalidation import DataValidation

    leads = payload["leads"]
    title = payload["title"]

    wb = openpyxl.Workbook()

    # Color Palette
    NAVY_FILL = PatternFill("solid", fgColor="0F172A")
    HEADER_FILL = PatternFill("solid", fgColor="1E293B")
    ACCENT_FILL = PatternFill("solid", fgColor="4F46E5")
    CARD_FILL = PatternFill("solid", fgColor="F8FAFC")
    ZEBRA_FILL = PatternFill("solid", fgColor="F1F5F9")
    GREEN_FILL = PatternFill("solid", fgColor="DCFCE7")
    AMBER_FILL = PatternFill("solid", fgColor="FEF3C7")
    ROSE_FILL = PatternFill("solid", fgColor="FFE4E6")

    TITLE_FONT = Font(name="Calibri", size=18, bold=True, color="FFFFFF")
    SUB_FONT = Font(name="Calibri", size=11, color="CBD5E1")
    H2_FONT = Font(name="Calibri", size=12, bold=True, color="0F172A")
    TH_FONT = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
    BODY_FONT = Font(name="Calibri", size=10, color="0F172A")
    BOLD_FONT = Font(name="Calibri", size=10, bold=True, color="0F172A")
    LINK_FONT = Font(name="Calibri", size=10, color="2563EB", underline="single")
    GREEN_FONT = Font(name="Calibri", size=10, bold=True, color="166534")
    AMBER_FONT = Font(name="Calibri", size=10, bold=True, color="92400E")
    ROSE_FONT = Font(name="Calibri", size=10, bold=True, color="9F1239")

    THIN_SIDE = Side(style="thin", color="CBD5E1")
    CELL_BORDER = Border(left=THIN_SIDE, right=THIN_SIDE, top=THIN_SIDE, bottom=THIN_SIDE)

    # ==========================================================
    # SHEET 1: EXECUTIVE SUMMARY
    # ==========================================================
    ws_sum = wb.active
    ws_sum.title = "Executive Summary"
    ws_sum.views.sheetView[0].showGridLines = True

    ws_sum.merge_cells("A1:H1")
    ws_sum["A1"] = f"UNLOCKT x VOXO — {title.upper()}"
    ws_sum["A1"].font = TITLE_FONT
    ws_sum["A1"].fill = NAVY_FILL
    ws_sum["A1"].alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws_sum.row_dimensions[1].height = 38

    ws_sum.merge_cells("A2:H2")
    ws_sum["A2"] = f"Generated {datetime.now().strftime('%Y-%m-%d %H:%M')}  |  Total Prospects: {len(leads)}"
    ws_sum["A2"].font = SUB_FONT
    ws_sum["A2"].fill = HEADER_FILL
    ws_sum["A2"].alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws_sum.row_dimensions[2].height = 22

    total = len(leads)
    contactable = sum(1 for l in leads if l.get("email") or l.get("phone") or l.get("whatsapp"))
    with_web = sum(1 for l in leads if l.get("website"))
    high_fit = sum(1 for l in leads if float(l.get("fitScore") or 0) >= 75)
    avg_fit = round(sum(float(l.get("fitScore") or 0) for l in leads) / total, 1) if total else 0
    with_ads = sum(1 for l in leads if int(l.get("activeAdsCount") or 0) > 0)

    kpis = [
        ("Total Exported Prospects", total),
        ("Contactable (Email / Phone / WA)", f"{contactable} ({round(contactable * 100 / total, 1) if total else 0}%)"),
        ("With Website / Store", with_web),
        ("High-Fit Targets (>= 75 Score)", high_fit),
        ("Average VOXO Fit Score", f"{avg_fit} / 100"),
        ("Active Meta Ads Detected", with_ads),
    ]

    ws_sum["A4"] = "PORTFOLIO KPI SUMMARY"
    ws_sum["A4"].font = H2_FONT
    row_k = 5
    for label, val in kpis:
        ws_sum.cell(row=row_k, column=1, value=label).font = BOLD_FONT
        ws_sum.cell(row=row_k, column=1).fill = CARD_FILL
        ws_sum.cell(row=row_k, column=1).border = CELL_BORDER
        ws_sum.cell(row=row_k, column=2, value=val).font = BODY_FONT
        ws_sum.cell(row=row_k, column=2).fill = CARD_FILL
        ws_sum.cell(row=row_k, column=2).border = CELL_BORDER
        ws_sum.cell(row=row_k, column=2).alignment = Alignment(horizontal="right")
        row_k += 1

    # Country Breakdown Table
    country_counts = Counter(safe_str(l.get("countryLabel") or l.get("countryCode"), "Global") for l in leads)
    ws_sum["D4"] = "COUNTRY / MARKET BREAKDOWN"
    ws_sum["D4"].font = H2_FONT
    ws_sum["D5"] = "Country / Region"
    ws_sum["E5"] = "Prospects"
    for col in ("D5", "E5"):
        ws_sum[col].font = TH_FONT
        ws_sum[col].fill = ACCENT_FILL
        ws_sum[col].alignment = Alignment(horizontal="center")

    r_c = 6
    for country, count in country_counts.most_common(10):
        ws_sum.cell(row=r_c, column=4, value=country).border = CELL_BORDER
        c2 = ws_sum.cell(row=r_c, column=5, value=count)
        c2.border = CELL_BORDER
        c2.alignment = Alignment(horizontal="right")
        r_c += 1

    if r_c > 6:
        chart = BarChart()
        chart.type = "col"
        chart.style = 10
        chart.title = "Prospects by Country / Market"
        chart.y_axis.title = "Prospects"
        data_ref = Reference(ws_sum, min_col=5, min_row=5, max_row=r_c - 1)
        cats_ref = Reference(ws_sum, min_col=4, min_row=6, max_row=r_c - 1)
        chart.add_data(data_ref, titles_from_data=True)
        chart.set_categories(cats_ref)
        chart.legend = None
        chart.width = 14
        chart.height = 8
        ws_sum.add_chart(chart, "D18")

    # Source Engine Breakdown
    source_counts = Counter(safe_str(l.get("sourceEngine"), "manual") for l in leads)
    ws_sum["G4"] = "DISCOVERY ENGINE BREAKDOWN"
    ws_sum["G4"].font = H2_FONT
    ws_sum["G5"] = "Discovery Source"
    ws_sum["H5"] = "Prospects"
    for col in ("G5", "H5"):
        ws_sum[col].font = TH_FONT
        ws_sum[col].fill = ACCENT_FILL
        ws_sum[col].alignment = Alignment(horizontal="center")
    r_s = 6
    for src, cnt in source_counts.most_common(10):
        ws_sum.cell(row=r_s, column=7, value=src).border = CELL_BORDER
        c_val = ws_sum.cell(row=r_s, column=8, value=cnt)
        c_val.border = CELL_BORDER
        c_val.alignment = Alignment(horizontal="right")
        r_s += 1

    sum_widths = {1: 32, 2: 18, 3: 4, 4: 24, 5: 14, 6: 4, 7: 24, 8: 14}
    for col_idx, w in sum_widths.items():
        ws_sum.column_dimensions[get_column_letter(col_idx)].width = w

    # ==========================================================
    # SHEET 2: SELECTED LEADS (Main Workhorse Table)
    # ==========================================================
    ws_leads = wb.create_sheet(title="Selected Leads")
    ws_leads.freeze_panes = "A2"

    headers = [
        "#",
        "Instagram Handle",
        "Brand / Name",
        "Category / Niche",
        "Country",
        "Language",
        "Followers",
        "Avg Views",
        "Avg Likes",
        "VOXO Fit",
        "Email",
        "Phone / WhatsApp",
        "Website",
        "Platform / Ads",
        "Discovery Source",
        "2 Reels + 1 Post URLs",
        "Collections / Bio Snippet",
        "Tailored VOXO Pitch",
        "In CRM",
    ]

    ws_leads.row_dimensions[1].height = 28
    for col_idx, h in enumerate(headers, start=1):
        cell = ws_leads.cell(row=1, column=col_idx, value=h)
        cell.font = TH_FONT
        cell.fill = HEADER_FILL
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = CELL_BORDER

    for idx, lead in enumerate(leads, start=1):
        r = idx + 1
        ws_leads.row_dimensions[r].height = 46
        row_fill = ZEBRA_FILL if idx % 2 == 0 else None

        handle = safe_str(lead.get("username")).lstrip("@")
        full_name = safe_str(lead.get("fullName"), handle)
        cat_niche = safe_str(lead.get("categoryName") or lead.get("brandType"), "brand")
        country = safe_str(lead.get("countryLabel") or lead.get("countryCode"), "Global")
        lang = safe_str(lead.get("language"), "en").upper()
        followers = int(lead.get("followers") or 0)
        avg_views = int(lead.get("avgViews") or 0)
        avg_likes = int(lead.get("avgLikes") or 0)
        fit_score = int(round(float(lead.get("fitScore") or 0)))
        email = safe_str(lead.get("email"))
        wa_or_phone = safe_str(lead.get("whatsapp") or lead.get("phone"))
        website = safe_str(lead.get("website"))
        platform = safe_str(lead.get("storePlatform"))
        ads_cnt = int(lead.get("activeAdsCount") or 0)
        plat_summary = f"{platform or 'Instagram'}{' | ' + str(ads_cnt) + ' Ads' if ads_cnt > 0 else ''}"
        discovered_from = safe_str(lead.get("discoveredFrom") or lead.get("sourceEngine"))
        sample_media = list(lead.get("sampleMedia") or [])[:3]
        media_urls_str = "\n".join(f"[{m.get('mediaType', 'post').upper()}] {safe_str(m.get('url'))}" for m in sample_media if m.get("url"))
        cols_str = ", ".join(lead.get("collections") or [])
        bio_snippet = safe_str(lead.get("bio"))[:220]
        combined_notes = f"[{cols_str}] {bio_snippet}".strip() if cols_str else bio_snippet
        pitch = safe_str(lead.get("aiPitch"))
        in_crm = "Yes" if lead.get("inCrm") else "No"

        vals = [
            idx,
            f"@{handle}",
            full_name,
            cat_niche,
            country,
            lang,
            followers if followers > 0 else "Unfetched",
            avg_views if avg_views > 0 else "—",
            avg_likes if avg_likes > 0 else "—",
            fit_score,
            email or "—",
            wa_or_phone or "—",
            website or "—",
            plat_summary,
            discovered_from,
            media_urls_str or "—",
            combined_notes,
            pitch,
            in_crm,
        ]

        for col_idx, val in enumerate(vals, start=1):
            c = ws_leads.cell(row=r, column=col_idx, value=val)
            c.font = BODY_FONT
            c.border = CELL_BORDER
            c.alignment = Alignment(vertical="top", wrap_text=(col_idx in (15, 16, 17, 18)))
            if row_fill:
                c.fill = row_fill

        # Hyperlink styling
        ig_cell = ws_leads.cell(row=r, column=2)
        if handle:
            ig_cell.hyperlink = f"https://instagram.com/{handle}"
            ig_cell.font = LINK_FONT

        if email:
            em_cell = ws_leads.cell(row=r, column=11)
            em_cell.hyperlink = f"mailto:{email}"
            em_cell.font = LINK_FONT

        wa_digits = digits_only(wa_or_phone)
        if wa_digits and len(wa_digits) >= 8:
            wa_cell = ws_leads.cell(row=r, column=12)
            wa_text = f"?text={quote(pitch[:450])}" if pitch else ""
            wa_cell.hyperlink = f"https://wa.me/{wa_digits}{wa_text}"
            wa_cell.font = LINK_FONT

        if website.startswith("http"):
            w_cell = ws_leads.cell(row=r, column=13)
            w_cell.hyperlink = website
            w_cell.font = LINK_FONT

        # Numeric formatting
        for num_col in (7, 8, 9):
            nc = ws_leads.cell(row=r, column=num_col)
            if isinstance(nc.value, int):
                nc.number_format = "#,##0"
                nc.alignment = Alignment(horizontal="right", vertical="top")

        # Fit score badge color
        score_cell = ws_leads.cell(row=r, column=10)
        score_cell.alignment = Alignment(horizontal="center", vertical="top")
        if fit_score >= 78:
            score_cell.fill = GREEN_FILL
            score_cell.font = GREEN_FONT
        elif fit_score >= 58:
            score_cell.fill = AMBER_FILL
            score_cell.font = AMBER_FONT
        else:
            score_cell.fill = ROSE_FILL
            score_cell.font = ROSE_FONT

    ws_leads.auto_filter.ref = f"A1:{get_column_letter(len(headers))}{max(2, len(leads) + 1)}"

    leads_widths = {
        1: 5, 2: 20, 3: 22, 4: 18, 5: 15, 6: 9, 7: 11, 8: 11, 9: 11, 10: 10,
        11: 24, 12: 19, 13: 26, 14: 17, 15: 24, 16: 36, 17: 34, 18: 46, 19: 9,
    }
    for col_idx, w in leads_widths.items():
        ws_leads.column_dimensions[get_column_letter(col_idx)].width = w

    # ==========================================================
    # SHEET 3: OUTREACH TRACKER
    # ==========================================================
    ws_out = wb.create_sheet(title="Outreach Tracker")
    ws_out.freeze_panes = "A2"

    out_headers = [
        "Handle", "Brand Name", "Country", "Best Channel",
        "Contact Target", "WhatsApp Quick Chat", "Tailored Pitch Message", "Outreach Status",
        "Follow-Up Date", "Notes"
    ]
    ws_out.row_dimensions[1].height = 26
    for col_idx, h in enumerate(out_headers, start=1):
        c = ws_out.cell(row=1, column=col_idx, value=h)
        c.font = TH_FONT
        c.fill = ACCENT_FILL
        c.border = CELL_BORDER
        c.alignment = Alignment(horizontal="center", vertical="center")

    dv_status = DataValidation(
        type="list",
        formula1='"Pending,Sent,Replied,Sample Sent,Booked Call,Won,Skipped"',
        allow_blank=True,
    )
    ws_out.add_data_validation(dv_status)

    for idx, lead in enumerate(leads, start=1):
        r = idx + 1
        ws_out.row_dimensions[r].height = 38
        handle = safe_str(lead.get("username")).lstrip("@")
        pitch_str = safe_str(lead.get("aiPitch"))
        wa_raw = safe_str(lead.get("whatsapp") or lead.get("phone"))
        wa_digits_out = digits_only(wa_raw)
        best_channel = "WhatsApp" if (wa_digits_out and len(wa_digits_out) >= 8) else ("Email" if lead.get("email") else "Instagram DM")
        target = wa_raw or safe_str(lead.get("email")) or f"https://instagram.com/{handle}"

        row_vals = [
            f"@{handle}",
            safe_str(lead.get("fullName"), handle),
            safe_str(lead.get("countryLabel") or lead.get("countryCode"), "Global"),
            best_channel,
            target,
            "Open WhatsApp Pitch" if (wa_digits_out and len(wa_digits_out) >= 8) else "DM on Instagram",
            pitch_str,
            "Pending",
            "",
            "",
        ]
        for col_idx, val in enumerate(row_vals, start=1):
            c = ws_out.cell(row=r, column=col_idx, value=val)
            c.font = BODY_FONT
            c.border = CELL_BORDER
            c.alignment = Alignment(vertical="top", wrap_text=(col_idx == 7))
        if wa_digits_out and len(wa_digits_out) >= 8:
            wa_out_cell = ws_out.cell(row=r, column=6)
            wa_q = f"?text={quote(pitch_str[:450])}" if pitch_str else ""
            wa_out_cell.hyperlink = f"https://wa.me/{wa_digits_out}{wa_q}"
            wa_out_cell.font = LINK_FONT
        elif handle:
            dm_cell = ws_out.cell(row=r, column=6)
            dm_cell.hyperlink = f"https://instagram.com/{handle}"
            dm_cell.font = LINK_FONT
        dv_status.add(ws_out.cell(row=r, column=8))

    out_widths = {1: 22, 2: 24, 3: 16, 4: 14, 5: 26, 6: 22, 7: 54, 8: 16, 9: 16, 10: 26}
    for col_idx, w in out_widths.items():
        ws_out.column_dimensions[get_column_letter(col_idx)].width = w

    os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)
    wb.save(output_path)
    return {"outputPath": output_path, "rows": len(leads), "sheets": ["Executive Summary", "Selected Leads", "Outreach Tracker"]}


def resize_image_to_data_uri(img_path, max_w=340, max_h=440):
    try:
        if not img_path or not os.path.exists(img_path):
            return ""
        with Image.open(img_path) as im:
            im = im.convert("RGB")
            im.thumbnail((max_w, max_h))
            buf = io.BytesIO()
            im.save(buf, format="JPEG", quality=78, optimize=True)
            b64 = base64.b64encode(buf.getvalue()).decode("ascii")
            return f"data:image/jpeg;base64,{b64}"
    except Exception:
        return ""


def resolve_local_thumb_path(local_or_url, thumbs_dir):
    val = safe_str(local_or_url)
    if val.startswith("/thumbnails/") and thumbs_dir:
        return os.path.join(thumbs_dir, os.path.basename(val))
    return ""


def resolve_lead_visual_uri(lead, thumbs_dir):
    # 1. Check cached sampleMedia thumbnails (2 Reels + 1 Post)
    for m in (lead.get("sampleMedia") or []):
        cpath = resolve_local_thumb_path(m.get("localThumbUrl") or m.get("thumbUrl"), thumbs_dir)
        uri = resize_image_to_data_uri(cpath)
        if uri:
            return uri
    # 2. Check cached local avatar
    avatar_cpath = resolve_local_thumb_path(lead.get("localAvatarUrl"), thumbs_dir)
    if avatar_cpath:
        uri = resize_image_to_data_uri(avatar_cpath)
        if uri:
            return uri
    # 3. Prefer local vault cached thumbnail if lead came from collection / CLIP miner
    for s in (lead.get("sampleItems") or []):
        thumb_url = safe_str(s.get("thumbUrl"))
        item_id = safe_str(s.get("id"))
        candidates = []
        if thumb_url.startswith("/thumbnails/"):
            candidates.append(os.path.join(thumbs_dir, os.path.basename(thumb_url)))
        if item_id:
            clean = item_id.split("_")[0]
            for cid in (item_id, clean):
                for ext in (".jpg", ".jpeg", ".webp", ".png"):
                    candidates.append(os.path.join(thumbs_dir, f"{cid}{ext}"))
        for cpath in candidates:
            uri = resize_image_to_data_uri(cpath)
            if uri:
                return uri
    return ""


def capture_live_screenshots(leads, max_shots=8):
    """Optionally capture compact live website/IG screenshots with headless Chrome."""
    shots = {}
    if max_shots <= 0:
        return shots
    targets = []
    for l in leads:
        url = safe_str(l.get("website"))
        if url.startswith("http") and "instagram.com" not in url.lower():
            targets.append((safe_str(l.get("username")).lstrip("@"), url))
        if len(targets) >= max_shots:
            break
    if not targets:
        return shots

    try:
        from playwright.sync_api import sync_playwright
        exe_path = next((p for p in CHROME_EXE_CANDIDATES if os.path.exists(p)), None)
        with sync_playwright() as p:
            browser = p.chromium.launch(
                executable_path=exe_path,
                headless=True,
                args=["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"],
            )
            context = browser.new_context(viewport={"width": 1280, "height": 780})
            page = context.new_page()
            for handle, url in targets:
                try:
                    page.goto(url, wait_until="domcontentloaded", timeout=10000)
                    page.wait_for_timeout(700)
                    png_bytes = page.screenshot(type="jpeg", quality=72)
                    with Image.open(io.BytesIO(png_bytes)) as im:
                        im = im.convert("RGB")
                        im.thumbnail((420, 260))
                        buf = io.BytesIO()
                        im.save(buf, format="JPEG", quality=76)
                        shots[handle] = f"data:image/jpeg;base64,{base64.b64encode(buf.getvalue()).decode('ascii')}"
                except Exception:
                    continue
            browser.close()
    except Exception:
        pass
    return shots


def export_pdf(payload, output_path, thumbs_dir="", take_screenshots=False, max_screenshots=8):
    import fitz
    from playwright.sync_api import sync_playwright

    leads = payload["leads"]
    title = payload["title"]
    total = len(leads)

    live_shots = capture_live_screenshots(leads, max_shots=max_screenshots) if take_screenshots else {}

    contactable = sum(1 for l in leads if l.get("email") or l.get("phone") or l.get("whatsapp"))
    high_fit = sum(1 for l in leads if float(l.get("fitScore") or 0) >= 75)
    avg_fit = round(sum(float(l.get("fitScore") or 0) for l in leads) / total, 1) if total else 0
    country_counts = Counter(safe_str(l.get("countryLabel") or l.get("countryCode"), "Global") for l in leads)

    featured = leads[:36]
    cards_html = []
    for idx, lead in enumerate(featured, start=1):
        handle = safe_str(lead.get("username")).lstrip("@")
        full_name = html.escape(safe_str(lead.get("fullName"), handle))
        country = html.escape(safe_str(lead.get("countryLabel") or lead.get("countryCode"), "Global"))
        lang = html.escape(safe_str(lead.get("language"), "en").upper())
        fit_score = int(round(float(lead.get("fitScore") or 0)))
        followers = int(lead.get("followers") or 0)
        fol_str = f"{followers:,}" if followers > 0 else "Unfetched"
        email = safe_str(lead.get("email"))
        wa_phone = safe_str(lead.get("whatsapp") or lead.get("phone"))
        website = safe_str(lead.get("website"))
        platform = html.escape(safe_str(lead.get("storePlatform"), ""))
        discovered = html.escape(safe_str(lead.get("discoveredFrom") or lead.get("sourceEngine")))
        bio = html.escape(safe_str(lead.get("bio"))[:170])
        pitch = html.escape(safe_str(lead.get("aiPitch"))[:260])

        shot_uri = live_shots.get(handle) or resolve_lead_visual_uri(lead, thumbs_dir)
        avatar_uri = resize_image_to_data_uri(resolve_local_thumb_path(lead.get("localAvatarUrl"), thumbs_dir), max_w=96, max_h=96)
        initial = html.escape((handle[:2] or "LH").upper())
        if shot_uri:
            media_block = f'<img class="card-shot" src="{shot_uri}" alt="@{html.escape(handle)}">'
        else:
            media_block = f'<div class="card-shot placeholder"><span>@{html.escape(handle)}</span><small>{country}</small></div>'

        mini_strip_imgs = []
        for sm in (lead.get("sampleMedia") or [])[:3]:
            mu = resize_image_to_data_uri(resolve_local_thumb_path(sm.get("localThumbUrl") or sm.get("thumbUrl"), thumbs_dir), max_w=120, max_h=150)
            mhref = html.escape(safe_str(sm.get("url"), f"https://instagram.com/{handle}"))
            mtag = "REEL" if sm.get("mediaType") == "reel" else "POST"
            if mu:
                mini_strip_imgs.append(f'<a href="{mhref}" style="display:inline-block;position:relative;width:36px;height:44px;border-radius:4px;overflow:hidden;border:1px solid rgba(148,163,184,0.3);"><img src="{mu}" style="width:100%;height:100%;object-fit:cover;"><span style="position:absolute;bottom:1px;left:2px;font-size:6.5px;background:rgba(0,0,0,0.75);color:#fff;padding:0 2px;border-radius:2px;">{mtag}</span></a>')
        mini_strip_html = f'<div style="display:flex;gap:4px;margin-top:4px;">{"".join(mini_strip_imgs)}</div>' if mini_strip_imgs else ""

        avatar_dot_html = f'<img src="{avatar_uri}" style="width:28px;height:28px;border-radius:50%;object-fit:cover;flex-shrink:0;">' if avatar_uri else f'<div class="avatar-dot">{initial}</div>'

        raw_pitch = safe_str(lead.get("aiPitch"))
        wa_digits = digits_only(wa_phone)
        contact_pills = []
        contact_pills.append(f'<a class="pill ig" href="https://instagram.com/{html.escape(handle)}">@{html.escape(handle)}</a>')
        if email:
            contact_pills.append(f'<a class="pill em" href="mailto:{html.escape(email)}">{html.escape(email)}</a>')
        if wa_digits and len(wa_digits) >= 8:
            wa_href = f"https://wa.me/{wa_digits}?text={quote(raw_pitch[:400])}" if raw_pitch else f"https://wa.me/{wa_digits}"
            contact_pills.append(f'<a class="pill wa" href="{html.escape(wa_href)}">{html.escape(wa_phone)}</a>')
        if website.startswith("http"):
            short_web = html.escape(re.sub(r"^https?://(www\.)?", "", website).split("/")[0])
            contact_pills.append(f'<a class="pill web" href="{html.escape(website)}">{short_web}</a>')

        fit_cls = "high" if fit_score >= 78 else ("mid" if fit_score >= 58 else "low")
        cards_html.append(f"""
        <div class="lead-card">
            <div class="card-media">
                {media_block}
                <div class="fit-tag {fit_cls}">{fit_score} FIT</div>
            </div>
            <div class="card-body">
                <div class="card-top">
                    {avatar_dot_html}
                    <div>
                        <div class="card-title">{idx}. {full_name}</div>
                        <div class="card-sub">{country} &bull; {lang} &bull; {fol_str} followers{(' &bull; ' + platform) if platform else ''}</div>
                    </div>
                </div>
                <div class="card-source">Source: {discovered}</div>
                <div class="card-bio">{bio or 'No bio snippet recorded yet — use Deep Enrich to crawl profile and website.'}</div>
                <div class="card-pills">{''.join(contact_pills)}</div>
                {mini_strip_html}
                <div class="card-pitch"><strong>VOXO Pitch:</strong> {pitch}</div>
            </div>
        </div>
        """)

    table_rows = []
    for idx, lead in enumerate(leads, start=1):
        handle = safe_str(lead.get("username")).lstrip("@")
        full_name = html.escape(safe_str(lead.get("fullName"), handle)[:40])
        country = html.escape(safe_str(lead.get("countryLabel") or lead.get("countryCode"), "Global"))
        followers = int(lead.get("followers") or 0)
        fol_str = f"{followers:,}" if followers > 0 else "-"
        fit_score = int(round(float(lead.get("fitScore") or 0)))
        email = safe_str(lead.get("email"))
        phone = safe_str(lead.get("whatsapp") or lead.get("phone"))
        website = safe_str(lead.get("website"))
        src = html.escape(safe_str(lead.get("discoveredFrom") or lead.get("sourceEngine"))[:42])
        wa_digits = digits_only(phone)

        em_html = f'<a href="mailto:{html.escape(email)}">{html.escape(email)}</a>' if email else "-"
        ph_html = f'<a href="https://wa.me/{wa_digits}">{html.escape(phone)}</a>' if (wa_digits and len(wa_digits) >= 8) else (html.escape(phone) or "-")
        if website.startswith("http"):
            short_web_row = re.sub(r"^https?://(www\.)?", "", website).split("/")[0]
            web_html = f'<a href="{html.escape(website)}">{html.escape(short_web_row)}</a>'
        else:
            web_html = "-"

        table_rows.append(f"""
        <tr>
            <td>{idx}</td>
            <td><a href="https://instagram.com/{html.escape(handle)}">@{html.escape(handle)}</a></td>
            <td>{full_name}</td>
            <td>{country}</td>
            <td style="text-align:right;">{fol_str}</td>
            <td style="text-align:center;font-weight:700;">{fit_score}</td>
            <td>{em_html}</td>
            <td>{ph_html}</td>
            <td>{web_html}</td>
            <td>{src}</td>
        </tr>
        """)

    country_chips = "".join(
        f'<div class="geo-chip"><span>{html.escape(k)}</span><strong>{v}</strong></div>'
        for k, v in country_counts.most_common(8)
    )

    doc_html = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{html.escape(title)}</title>
<style>
@page {{
    size: A4 landscape;
    margin: 10mm 11mm;
}}
* {{ box-sizing: border-box; }}
body {{
    margin: 0;
    padding: 0;
    background: #0b1020;
    color: #e2e8f0;
    font-family: 'Segoe UI', Tahoma, Arial, sans-serif;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
}}
a {{ color: #60a5fa; text-decoration: none; }}
.cover {{
    min-height: 175mm;
    background: radial-gradient(circle at top right, #1e1b4b, #0b1020 65%);
    border: 1px solid rgba(148,163,184,0.22);
    border-radius: 16px;
    padding: 28px 34px;
    page-break-after: always;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
}}
.badge-top {{
    display: inline-block;
    padding: 6px 14px;
    border-radius: 999px;
    background: rgba(99,102,241,0.22);
    border: 1px solid rgba(129,140,248,0.45);
    color: #c7d2fe;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.08em;
}}
h1.hero {{
    font-size: 30px;
    margin: 14px 0 8px;
    color: #ffffff;
    line-height: 1.18;
}}
.subtitle {{
    font-size: 13px;
    color: #94a3b8;
    max-width: 720px;
}}
.kpi-grid {{
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 14px;
    margin: 22px 0;
}}
.kpi-box {{
    background: rgba(15,23,42,0.85);
    border: 1px solid rgba(148,163,184,0.2);
    border-radius: 12px;
    padding: 14px 16px;
}}
.kpi-num {{
    font-size: 24px;
    font-weight: 800;
    color: #ffffff;
}}
.kpi-lbl {{
    font-size: 11px;
    color: #94a3b8;
    margin-top: 4px;
}}
.geo-row {{
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 10px;
}}
.geo-chip {{
    display: flex;
    gap: 8px;
    align-items: center;
    padding: 6px 12px;
    border-radius: 999px;
    background: rgba(30,41,59,0.9);
    border: 1px solid rgba(148,163,184,0.2);
    font-size: 11px;
}}
.toc-links {{
    display: flex;
    gap: 14px;
    margin-top: 16px;
}}
.toc-btn {{
    padding: 9px 16px;
    border-radius: 8px;
    background: rgba(59,130,246,0.18);
    border: 1px solid rgba(96,165,250,0.4);
    color: #bfdbfe;
    font-size: 12px;
    font-weight: 700;
}}
.section-hdr {{
    margin: 0 0 12px;
    padding-bottom: 6px;
    border-bottom: 1px solid rgba(148,163,184,0.25);
    display: flex;
    justify-content: space-between;
    align-items: baseline;
}}
.section-hdr h2 {{
    margin: 0;
    font-size: 18px;
    color: #f8fafc;
}}
.cards-grid {{
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 12px;
}}
.lead-card {{
    display: grid;
    grid-template-columns: 128px 1fr;
    gap: 12px;
    background: #111827;
    border: 1px solid rgba(148,163,184,0.22);
    border-radius: 12px;
    padding: 10px;
    break-inside: avoid;
    page-break-inside: avoid;
}}
.card-media {{
    position: relative;
    height: 164px;
    border-radius: 8px;
    overflow: hidden;
    background: #1e293b;
}}
.card-shot {{
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
}}
.card-shot.placeholder {{
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    padding: 8px;
    background: linear-gradient(135deg, #1e1b4b, #0f172a);
    color: #c7d2fe;
    font-size: 11px;
    font-weight: 700;
}}
.card-shot.placeholder small {{
    margin-top: 4px;
    color: #94a3b8;
    font-weight: 400;
}}
.fit-tag {{
    position: absolute;
    bottom: 6px;
    left: 6px;
    padding: 2px 7px;
    border-radius: 6px;
    font-size: 10px;
    font-weight: 800;
}}
.fit-tag.high {{ background: #10b981; color: #052e16; }}
.fit-tag.mid {{ background: #f59e0b; color: #451a03; }}
.fit-tag.low {{ background: #64748b; color: #ffffff; }}
.card-top {{
    display: flex;
    align-items: center;
    gap: 8px;
}}
.avatar-dot {{
    width: 28px;
    height: 28px;
    border-radius: 50%;
    background: linear-gradient(135deg, #6366f1, #ec4899);
    color: #ffffff;
    font-size: 11px;
    font-weight: 800;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
}}
.card-title {{ font-size: 13px; font-weight: 700; color: #ffffff; }}
.card-sub {{ font-size: 10px; color: #94a3b8; }}
.card-source {{ font-size: 10px; color: #a5b4fc; margin-top: 4px; }}
.card-bio {{ font-size: 10px; color: #cbd5e1; margin-top: 5px; line-height: 1.35; }}
.card-pills {{ display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; }}
.pill {{
    padding: 2px 7px;
    border-radius: 5px;
    font-size: 9.5px;
    background: rgba(59,130,246,0.16);
    border: 1px solid rgba(96,165,250,0.3);
    color: #bfdbfe;
}}
.pill.wa {{ background: rgba(16,185,129,0.16); border-color: rgba(52,211,153,0.35); color: #a7f3d0; }}
.pill.em {{ background: rgba(245,158,11,0.16); border-color: rgba(251,191,36,0.35); color: #fde68a; }}
.card-pitch {{
    margin-top: 6px;
    padding: 5px 7px;
    background: rgba(15,23,42,0.85);
    border-left: 2px solid #818cf8;
    font-size: 9.5px;
    color: #e2e8f0;
    line-height: 1.3;
}}
.directory-page {{ page-break-before: always; }}
table.dir-table {{
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
    font-size: 9.5px;
}}
table.dir-table th {{
    background: #1e293b;
    color: #f8fafc;
    text-align: left;
    padding: 6px 5px;
    border: 1px solid rgba(148,163,184,0.25);
}}
table.dir-table td {{
    padding: 5px;
    border: 1px solid rgba(148,163,184,0.16);
    word-break: break-word;
    vertical-align: top;
    color: #e2e8f0;
}}
table.dir-table tr:nth-child(even) td {{ background: rgba(30,41,59,0.45); }}
</style>
</head>
<body>
    <section id="top-cover" class="cover">
        <div>
            <span class="badge-top">UNLOCKT x VOXO CREATOR OS &bull; LEAD HUNTER DOSSIER</span>
            <h1 class="hero">{html.escape(title)}</h1>
            <div class="subtitle">
                Interactive visual prospect book containing verified Instagram brands, lookalike discovery chains,
                sanitized contacts, local vault reference visuals, and tailored multilingual VOXO AI shoot pitches.
            </div>
            <div class="kpi-grid">
                <div class="kpi-box"><div class="kpi-num">{total}</div><div class="kpi-lbl">Total Qualified Prospects</div></div>
                <div class="kpi-box"><div class="kpi-num">{contactable}</div><div class="kpi-lbl">Direct Contactable (Email / Phone / WA)</div></div>
                <div class="kpi-box"><div class="kpi-num">{high_fit}</div><div class="kpi-lbl">High-Fit Targets (75+ Score)</div></div>
                <div class="kpi-box"><div class="kpi-num">{avg_fit}</div><div class="kpi-lbl">Average Fit Score / 100</div></div>
            </div>
            <div style="font-size:11px; color:#94a3b8; margin-top:8px;">Top Countries &amp; Markets</div>
            <div class="geo-row">{country_chips}</div>
            <div class="toc-links">
                <a class="toc-btn" href="#section-visual-cards">Jump to Visual Prospect Cards ({len(featured)})</a>
                <a class="toc-btn" href="#section-directory">Jump to Full Contact Directory ({total})</a>
            </div>
        </div>
        <div style="font-size:10px; color:#64748b;">
            Generated {datetime.now().strftime('%Y-%m-%d %H:%M')} &bull; Click any @handle, email, WhatsApp number, or URL to open directly.
        </div>
    </section>

    <section id="section-visual-cards">
        <div class="section-hdr">
            <h2>Visual Prospect Dossiers (Top {len(featured)} Ranked by VOXO Fit)</h2>
            <span style="font-size:11px; color:#94a3b8;">Includes vault visual references &amp; localized AI shoot pitches &bull; <a href="#top-cover">Back to Cover</a></span>
        </div>
        <div class="cards-grid">
            {''.join(cards_html)}
        </div>
    </section>

    <section id="section-directory" class="directory-page">
        <div class="section-hdr">
            <h2>Complete Clickable Prospect Directory ({total} Prospects)</h2>
            <span style="font-size:11px; color:#94a3b8;">Direct IG, Email, WhatsApp &amp; Website Links &bull; <a href="#top-cover">Back to Cover</a></span>
        </div>
        <table class="dir-table">
            <colgroup>
                <col style="width:4%">
                <col style="width:12%">
                <col style="width:12%">
                <col style="width:9%">
                <col style="width:8%">
                <col style="width:6%">
                <col style="width:14%">
                <col style="width:11%">
                <col style="width:12%">
                <col style="width:12%">
            </colgroup>
            <thead>
                <tr>
                    <th>#</th>
                    <th>Handle</th>
                    <th>Name</th>
                    <th>Country</th>
                    <th>Followers</th>
                    <th>Fit</th>
                    <th>Email</th>
                    <th>Phone / WA</th>
                    <th>Website</th>
                    <th>Source</th>
                </tr>
            </thead>
            <tbody>
                {''.join(table_rows)}
            </tbody>
        </table>
    </section>
</body>
</html>"""

    os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)
    tmp_html = tempfile.NamedTemporaryFile(delete=False, suffix=".html", mode="w", encoding="utf-8")
    tmp_pdf = output_path + ".raw.pdf"
    try:
        tmp_html.write(doc_html)
        tmp_html.close()

        exe_path = next((p for p in CHROME_EXE_CANDIDATES if os.path.exists(p)), None)
        with sync_playwright() as p:
            browser = p.chromium.launch(
                executable_path=exe_path,
                headless=True,
                args=["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"],
            )
            page = browser.new_page()
            page.goto(f"file:///{tmp_html.name.replace(os.sep, '/')}", wait_until="load", timeout=45000)
            page.wait_for_timeout(400)
            page.pdf(
                path=tmp_pdf,
                format="A4",
                landscape=True,
                print_background=True,
                margin={"top": "10mm", "right": "11mm", "bottom": "10mm", "left": "11mm"},
            )
            browser.close()

        # Post-process TOC sidebar & safe link sanitization with PyMuPDF
        doc = fitz.open(tmp_pdf)
        toc = [[1, "Cover & KPI Summary", 1]]
        if doc.page_count >= 2:
            toc.append([1, "Visual Prospect Dossiers", 2])
        dir_page = doc.page_count
        for pno in range(doc.page_count):
            txt = doc[pno].get_text()
            if "Complete Clickable Prospect Directory" in txt:
                dir_page = pno + 1
                break
        toc.append([1, "Full Clickable Directory", dir_page])
        doc.set_toc(toc)

        # Repair/ensure clean internal & external links without rebuilding from dict
        for pno in range(doc.page_count):
            pg = doc[pno]
            for lnk in pg.get_links():
                if lnk.get("kind") == fitz.LINK_GOTO:
                    pg.update_link(lnk)

        doc.save(output_path, garbage=0, deflate=True)
        page_count = doc.page_count
        doc.close()

        return {
            "outputPath": output_path,
            "pages": page_count,
            "rows": len(leads),
            "liveScreenshotsCaptured": len(live_shots),
        }
    finally:
        for fp in (tmp_html.name, tmp_pdf):
            try:
                if os.path.exists(fp):
                    os.unlink(fp)
            except Exception:
                pass


def main():
    parser = argparse.ArgumentParser(description="Export Lead Hunter prospects to Excel or Interactive PDF")
    parser.add_argument("--input", required=True, help="Path to JSON input payload")
    parser.add_argument("--output", required=True, help="Output .xlsx or .pdf path")
    parser.add_argument("--mode", required=True, choices=["excel", "pdf"])
    parser.add_argument("--title", default="", help="Override export title")
    parser.add_argument("--thumbs-dir", default="", help="Path to local thumbnails folder")
    parser.add_argument("--screenshots", default="0", help="1 to capture live website screenshots in PDF")
    parser.add_argument("--max-screenshots", type=int, default=8, help="Max live website screenshots")
    args = parser.parse_args()

    payload = load_payload(args.input)
    if args.title:
        payload["title"] = args.title

    if args.mode == "excel":
        res = export_excel(payload, args.output)
    else:
        res = export_pdf(
            payload,
            args.output,
            thumbs_dir=args.thumbs_dir,
            take_screenshots=(str(args.screenshots) == "1"),
            max_screenshots=args.max_screenshots,
        )

    print(json.dumps({"success": True, **res}))


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(json.dumps({"success": False, "error": str(exc)}), file=sys.stderr)
        sys.exit(1)
