import { Resend } from "resend";

const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "gorilasdemontana@gmail.com";
const FROM_EMAIL = process.env.FROM_EMAIL || "Gorilas de Montaña <reservation@gorilasdemontana.com>";

function escapeHtml(value) {
  return String(value || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\"/g, "&quot;").replace(/'/g, "&#039;");
}

function adminEmailHtml({ name, email, travelDate, groupSize, message, locations, packageLabel }) {
  const rows = [["Customer Name", name], ["Email", email], ["Package", packageLabel], ["Trip Locations", locations], ["Travel Date", travelDate], ["Group Size", groupSize], ["Message", message || "Not provided"]];
  return `<!doctype html><html><body style="margin:0;padding:24px;background:#f1eae0;color:#1d1814;font-family:Arial,sans-serif"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:auto;background:#fff;border-radius:12px;overflow:hidden"><tr><td align="center" style="padding:24px;background:#46563b;color:#fff"><strong style="font-size:24px">GORILAS DE MONTAÑA</strong><br><span style="font-size:13px">New Trip Request</span></td></tr><tr><td style="padding:24px"><h2 style="margin:0 0 16px;color:#46563b">Trip Request Details</h2><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows.map(([label, value]) => `<tr><td style="padding:9px 0;border-bottom:1px solid #e8e0d4;font-weight:bold;width:40%;color:#46563b">${label}</td><td style="padding:9px 0;border-bottom:1px solid #e8e0d4">${escapeHtml(value)}</td></tr>`).join("")}</table></td></tr></table></body></html>`;
}

function customerEmailHtml({ name, logoUrl }) {
  const booking = `Hello <strong>${escapeHtml(name)}</strong>,<br><br>Gorilas de Montana team received your booking. Expected communication from us within <strong>24 hours.</strong><br><br>Thank you for beginning your adventure with us.`;
  const privacy = "Gorilas de Montaña will never use your information publicly without your permission.";
  return `<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>Booking Received - Gorilas de Montaña</title></head><body style="margin:0;padding:0;background:#f5f5f0;font-family:Georgia,'Times New Roman',serif"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f0"><tr><td align="center" style="padding:30px 14px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden"><tr><td align="center" style="padding:24px 24px 12px"><img src="${escapeHtml(logoUrl)}" alt="Gorilas de Montaña" width="160" style="display:block;margin:0 auto;border-radius:8px"></td></tr><tr><td style="padding:0 24px 24px;font-size:17px;line-height:1.6;color:#1d1814">${booking}<div style="height:16px;line-height:16px">&nbsp;</div><p style="margin:0;font-size:14px;color:#666;font-style:italic">${privacy}</p></td></tr></table></td></tr></table></body></html>`;
}

function publicOrigin(request) {
  const configured = process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL;
  if (configured) return configured.replace(/\/$/, "");
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  const protocol = request.headers.get("x-forwarded-proto") || "https";
  return host ? `${protocol}://${host}` : "";
}

export async function POST(request) {
  try {
    if (!process.env.RESEND_API_KEY) return Response.json({ error: "Email service not configured" }, { status: 500 });
    const { name, email, travelDate, groupSize, message, locations, packageLabel } = await request.json();
    if (!name || !email || !travelDate || !groupSize) return Response.json({ error: "Missing required fields" }, { status: 400 });

    const logoUrl = `${publicOrigin(request)}/images/darklogo.png`;
    const resend = new Resend(process.env.RESEND_API_KEY);
    const [adminResult, customerResult] = await Promise.all([
      resend.emails.send({ from: FROM_EMAIL, to: [ADMIN_EMAIL], subject: `New Trip Request from ${name} - ${packageLabel}`, html: adminEmailHtml({ name, email, travelDate, groupSize, message, locations, packageLabel }) }),
      resend.emails.send({ from: FROM_EMAIL, to: [email], subject: "Booking Received - Gorilas de Montaña", html: customerEmailHtml({ name, logoUrl }) }),
    ]);
    const sendError = adminResult.error || customerResult.error;
    if (sendError) {
      console.error("Resend rejected email:", sendError);
      return Response.json({ error: sendError.message || "Email provider rejected the request" }, { status: 502 });
    }
    return Response.json({ success: true, emailIds: [adminResult.data?.id, customerResult.data?.id] });
  } catch (error) {
    console.error("Resend error:", error);
    return Response.json({ error: "Failed to send email" }, { status: 500 });
  }
}
