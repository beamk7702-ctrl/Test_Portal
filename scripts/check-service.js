// A deliberately invalid account tests the complete production path without reading any record.
import { lookup } from "../server/report.js";
import { randomUUID } from "node:crypto";
if (process.env.VERCEL_ENV === "production") {
  const [status] = await lookup({username:randomUUID()+"@example.invalid",password:randomUUID()});
  if (status !== 401) throw new Error("Grade service did not return the expected authentication response");
  console.log("Grade service connectivity verified");
}
