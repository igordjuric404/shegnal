import { Resend } from "resend";

import { config } from "../configs/app.config";

export const getResend = () => {
  if (!config.RESEND.API_KEY) {
    throw new Error("RESEND_API_KEY is not configured");
  }

  return new Resend(config.RESEND.API_KEY);
};
