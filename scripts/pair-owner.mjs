// Run interactively on the owner's machine only. No file or external QR service.
import QRCode from "qrcode";
if (
  !process.stdout.isTTY ||
  process.env.NOXTEZ_LOCAL_DB !== "1" ||
  !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(process.env.SITE_URL || "")
)
  throw Error("Open a private local terminal in your Noxtez checkout.");
const secret = process.env.OWNER_TOTP_SECRET;
if (!/^[A-Z2-7]{32,104}={0,6}$/.test(secret || "")) throw Error("Check the authenticator setup in .env.local.");
const account =
  "otpauth://totp/Noxtez:Owner?issuer=Noxtez&algorithm=SHA1&digits=6&period=30&secret=" +
  encodeURIComponent(secret.replace(/=+$/, ""));
console.log(
  "Private setup code. Scan with an authenticator app, then close this terminal. Do not share or screenshot.",
);
console.log(await QRCode.toString(account, { type: "terminal", small: true }));
