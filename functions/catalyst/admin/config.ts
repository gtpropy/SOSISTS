import { z } from "zod";
import type { Env, PagesFunction } from "../_lib/env";
import { type AdminSession, hashSecret, isSameOrigin } from "../_lib/auth";
import { adminPage, banner, button, esc, field, htmlResponse, statusPill } from "../_lib/html";
import { getConfig, setConfigValue } from "../_lib/config";
import { logAction } from "../_lib/audit";
import { sendEmail } from "../_lib/email";
import { paymentVerifiedEmail, TICKET_QR_CID } from "../_lib/email-templates";
import { buildTicketPdf } from "../_lib/ticket-pdf";
import QRCode from "qrcode";

interface StaffRow {
  id: number;
  username: string;
  role: "admin" | "volunteer";
  created_at: string;
}

const EDITABLE_KEYS = [
  "event_name",
  "event_tagline",
  "day1_label",
  "day1_start",
  "day2_label",
  "build_end_time",
  "registration_deadline",
  "team_lock_date",
  "participant_cap",
  "fee_amount",
  "payment_esewa_id",
  "payment_esewa_pan",
  "payment_khalti_id",
  "payment_bank_name",
  "payment_bank_account_name",
  "payment_bank_account_number",
  "refund_policy_text",
] as const;

export const onRequestGet: PagesFunction<Env> = async ({ request, env, data }) => {
  const cfg = await getConfig(env.CATALYST_DB);
  const url = new URL(request.url);
  const notice = url.searchParams.get("notice");
  const noticeKind = url.searchParams.get("notice_kind") === "bad" ? "bad" : "good";
  const self = data.admin as AdminSession;

  const { results: staff } = await env.CATALYST_DB
    .prepare("SELECT id, username, role, created_at FROM admins ORDER BY created_at ASC")
    .all<StaffRow>();

  const body = `
    <h1>Config</h1>
    ${banner(notice, noticeKind)}
    <div class="card">
      <h3>Staff accounts</h3>
      <p class="cat-muted">Create a login for a volunteer (scanner + badges only) or another organizer (full admin). They can log in at <code>/catalyst/admin/login</code>.</p>
      <table class="cat-table">
        <tr><th>Username</th><th>Role</th><th></th></tr>
        ${staff
          .map(
            (s) => `
          <tr>
            <td>${esc(s.username)}${s.id === self.adminId ? " (you)" : ""}</td>
            <td>${esc(s.role)}</td>
            <td>
              ${
                s.id === self.adminId
                  ? ""
                  : `<form method="post" action="/catalyst/admin/config" style="display:inline" data-confirm="Remove staff account ${esc(s.username)}?">
                       <input type="hidden" name="action" value="remove_staff" /><input type="hidden" name="staff_id" value="${s.id}" />
                       <button type="submit" class="cat-btn cat-btn-danger" style="min-height:0;padding:4px 10px;font-size:0.8rem">Remove</button>
                     </form>`
              }
            </td>
          </tr>`,
          )
          .join("")}
      </table>
      <form method="post" action="/catalyst/admin/config" class="cat-row" style="margin-top:12px;align-items:flex-end">
        <input type="hidden" name="action" value="create_staff" />
        ${field({ label: "Username", name: "staff_username", required: true })}
        ${field({ label: "Password", name: "staff_password", type: "password", required: true })}
        ${field({
          label: "Role",
          name: "staff_role",
          required: true,
          value: "volunteer",
          options: [
            { value: "volunteer", label: "Volunteer (scanner only)" },
            { value: "admin", label: "Admin (full access)" },
          ],
        })}
        ${button("Add staff account", { type: "submit", variant: "ghost" })}
      </form>
    </div>
    <form method="post" action="/catalyst/admin/config">
      <input type="hidden" name="action" value="save_config" />
      <div class="card">
        <h3>Event facts</h3>
        ${field({ label: "Event name", name: "event_name", value: cfg.event_name })}
        ${field({ label: "Tagline", name: "event_tagline", value: cfg.event_tagline })}
        ${field({ label: "Day 1 label", name: "day1_label", value: cfg.day1_label })}
        ${field({ label: "Day 1 start time", name: "day1_start", value: cfg.day1_start })}
        ${field({ label: "Day 2 label", name: "day2_label", value: cfg.day2_label })}
        ${field({ label: "Build end time", name: "build_end_time", value: cfg.build_end_time })}
      </div>
      <div class="card">
        <h3>Dates &amp; cap</h3>
        ${field({ label: "Registration deadline", name: "registration_deadline", type: "datetime-local", value: cfg.registration_deadline.slice(0, 16) })}
        ${field({ label: "Team-lock date", name: "team_lock_date", type: "datetime-local", value: cfg.team_lock_date.slice(0, 16) })}
        ${field({ label: "Participant cap", name: "participant_cap", type: "number", value: String(cfg.participant_cap) })}
        ${field({ label: "Fee per person (NPR)", name: "fee_amount", type: "number", value: String(cfg.fee_amount) })}
      </div>
      <div class="card">
        <h3>Payment instructions</h3>
        <p class="cat-muted">These are shown to every participant on the Pay page. Real account details — enter them carefully.</p>
        ${field({ label: "eSewa ID", name: "payment_esewa_id", value: cfg.payment_esewa_id })}
        ${field({ label: "eSewa PAN number", name: "payment_esewa_pan", value: cfg.payment_esewa_pan, help: "Shown under the eSewa QR code on the pay page." })}
        ${field({ label: "Khalti ID", name: "payment_khalti_id", value: cfg.payment_khalti_id })}
        ${field({ label: "Bank name", name: "payment_bank_name", value: cfg.payment_bank_name })}
        ${field({ label: "Bank account name", name: "payment_bank_account_name", value: cfg.payment_bank_account_name })}
        ${field({ label: "Bank account number", name: "payment_bank_account_number", value: cfg.payment_bank_account_number })}
      </div>
      <div class="card">
        <h3>Refund policy</h3>
        <label class="cat-field"><span class="cat-field-label">Shown on request / in admin notes</span>
          <textarea name="refund_policy_text" class="cat-input" rows="4">${cfg.refund_policy_text}</textarea>
        </label>
      </div>
      ${button("Save config", { type: "submit" })}
    </form>

    <form method="post" action="/catalyst/admin/config">
      <input type="hidden" name="action" value="save_email" />
      <div class="card">
        <h3>Email notifications ${statusPill(cfg.gmail_address && cfg.gmail_app_password ? "Configured" : "Not set up", cfg.gmail_address && cfg.gmail_app_password ? "good" : "warn")}</h3>
        <p class="cat-muted">Participants get a "you're confirmed" email when their payment is verified. Nothing breaks without this — emails just won't send until both fields below are filled in.</p>
        ${field({ label: "Gmail address", name: "gmail_address", type: "email", value: cfg.gmail_address, placeholder: "ists.catalyst@gmail.com" })}
        ${field({
          label: "Gmail app password",
          name: "gmail_app_password",
          type: "password",
          placeholder: cfg.gmail_app_password ? "Leave blank to keep the current password" : "16-character app password",
          help: `Generate one at myaccount.google.com/apppasswords — not your regular Gmail password. ${cfg.gmail_app_password ? "Leave blank to keep the one already saved." : ""}`,
        })}
        ${button("Save email settings", { type: "submit" })}
      </div>
    </form>

    <div class="card">
      <form method="post" action="/catalyst/admin/config" class="cat-row" style="align-items:flex-end">
        <input type="hidden" name="action" value="send_test_email" />
        ${field({ label: "Send a test email to", name: "test_email", type: "email", placeholder: "you@example.com", required: true })}
        ${button("Send test email", { type: "submit", variant: "ghost" })}
      </form>
      <p class="cat-muted" style="margin-top:8px">Sends the exact "you're confirmed" email a participant gets when their payment is verified (with made-up name/Reg.No), so you can check it actually arrives.</p>
    </div>
  `;

  return htmlResponse(adminPage({ title: "Config — CATALYST Admin", body, path: new URL(request.url).pathname, role: self.role }));
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env, data }) => {
  if (!isSameOrigin(request)) return new Response("Bad request", { status: 400 });
  const admin = data.admin as AdminSession;
  const form = await request.formData();
  const action = String(form.get("action") ?? "save_config");

  if (action === "create_staff") {
    const username = String(form.get("staff_username") ?? "").trim();
    const password = String(form.get("staff_password") ?? "");
    const role = form.get("staff_role") === "admin" ? "admin" : "volunteer";

    if (username.length < 3 || password.length < 8) {
      return Response.redirect(
        new URL(
          `/catalyst/admin/config?notice=${encodeURIComponent("Username needs 3+ chars and password needs 8+ chars.")}`,
          request.url,
        ).toString(),
        303,
      );
    }

    const existing = await env.CATALYST_DB.prepare("SELECT id FROM admins WHERE username = ?1").bind(username).first();
    if (existing) {
      return Response.redirect(
        new URL(`/catalyst/admin/config?notice=${encodeURIComponent("That username is already taken.")}`, request.url).toString(),
        303,
      );
    }

    const hash = await hashSecret(password);
    const inserted = await env.CATALYST_DB
      .prepare("INSERT INTO admins (username, password_hash, role) VALUES (?1, ?2, ?3)")
      .bind(username, hash, role)
      .run();
    await logAction(env.CATALYST_DB, admin.adminId, "create_staff", `admin:${inserted.meta.last_row_id}`, `username=${username} role=${role}`);
    return Response.redirect(new URL("/catalyst/admin/config?notice=Staff account created.", request.url).toString(), 303);
  }

  if (action === "save_email") {
    const gmailAddress = String(form.get("gmail_address") ?? "").trim();
    const gmailAppPassword = String(form.get("gmail_app_password") ?? "").replace(/\s+/g, "");

    await setConfigValue(env.CATALYST_DB, "gmail_address", gmailAddress);
    // Blank means "leave the saved password alone" — the field is never
    // pre-filled with the real value, so an empty submit can't mean
    // "clear it" the way it does for the plain-text address above.
    if (gmailAppPassword) {
      await setConfigValue(env.CATALYST_DB, "gmail_app_password", gmailAppPassword);
    }

    await logAction(env.CATALYST_DB, admin.adminId, "update_config", undefined, "email settings");
    return Response.redirect(new URL("/catalyst/admin/config?notice=Email settings saved.", request.url).toString(), 303);
  }

  if (action === "send_test_email") {
    const parsed = z.string().trim().toLowerCase().email().safeParse(form.get("test_email"));
    if (!parsed.success) {
      return Response.redirect(
        new URL(`/catalyst/admin/config?notice=${encodeURIComponent("Enter a valid email address.")}&notice_kind=bad`, request.url).toString(),
        303,
      );
    }

    const cfg = await getConfig(env.CATALYST_DB);
    const creds = {
      user: cfg.gmail_address || env.GMAIL_ADDRESS || "",
      pass: cfg.gmail_app_password || env.GMAIL_APP_PASSWORD || "",
    };
    if (!creds.user || !creds.pass) {
      return Response.redirect(
        new URL(
          `/catalyst/admin/config?notice=${encodeURIComponent("Set and save the Gmail address + app password above first.")}&notice_kind=bad`,
          request.url,
        ).toString(),
        303,
      );
    }

    const mockVerifyCode = "TEST01";
    const { html, text } = paymentVerifiedEmail({
      name: "Test Participant",
      regNo: "CAT-TEST",
      teamName: "Sample Team",
      ticketUrl: `${new URL(request.url).origin}/catalyst/dashboard/ticket`,
    });

    try {
      const qrSvg = await QRCode.toString(`CAT-TEST:${mockVerifyCode}`, { type: "svg", margin: 1, width: 240 });
      const pdfBytes = await buildTicketPdf({
        name: "Test Participant",
        school: "SOS Hermann Gmeiner Secondary School Gandaki",
        className: "11",
        teamName: "Sample Team",
        regNo: "CAT-TEST",
        verifyCode: mockVerifyCode,
      });
      await sendEmail(creds, {
        to: parsed.data,
        toName: "Test Participant",
        subject: "You're confirmed for CATALYST!",
        html,
        text,
        inlineImages: [{ cid: TICKET_QR_CID, contentType: "image/svg+xml", data: new TextEncoder().encode(qrSvg) }],
        attachments: [{ filename: "ticket.pdf", contentType: "application/pdf", data: pdfBytes }],
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return Response.redirect(
        new URL(`/catalyst/admin/config?notice=${encodeURIComponent(`Test email failed: ${message}`)}&notice_kind=bad`, request.url).toString(),
        303,
      );
    }

    await logAction(env.CATALYST_DB, admin.adminId, "send_test_email", undefined, `to=${parsed.data}`);
    return Response.redirect(
      new URL(`/catalyst/admin/config?notice=${encodeURIComponent(`Test email sent to ${parsed.data} — check inbox and spam.`)}`, request.url).toString(),
      303,
    );
  }

  if (action === "remove_staff") {
    const staffId = Number(form.get("staff_id"));
    if (staffId === admin.adminId) {
      return Response.redirect(
        new URL(`/catalyst/admin/config?notice=${encodeURIComponent("You can't remove your own account.")}`, request.url).toString(),
        303,
      );
    }
    await env.CATALYST_DB.prepare("DELETE FROM admins WHERE id = ?1").bind(staffId).run();
    await logAction(env.CATALYST_DB, admin.adminId, "remove_staff", `admin:${staffId}`);
    return Response.redirect(new URL("/catalyst/admin/config?notice=Staff account removed.", request.url).toString(), 303);
  }

  for (const key of EDITABLE_KEYS) {
    const raw = form.get(key);
    if (raw === null) continue;
    let value = String(raw);
    if ((key === "registration_deadline" || key === "team_lock_date") && value) {
      value = new Date(value).toISOString();
    }
    await setConfigValue(env.CATALYST_DB, key, value);
  }

  await logAction(env.CATALYST_DB, admin.adminId, "update_config");
  return Response.redirect(new URL("/catalyst/admin/config?notice=Saved.", request.url).toString(), 303);
};
