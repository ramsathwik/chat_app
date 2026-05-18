import nodemailer from "nodemailer";
import Mailgen from "mailgen";
import { ApiError } from "./api-error.js";

const transport = nodemailer.createTransport({
  host: process.env.EMAIL_HOST,
  port: process.env.EMAIL_PORT,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

// ✅ create mailgen instance
const mailGenerator = new Mailgen({
  theme: "default",
  product: {
    name: "ChatApp",
    link: "https://chatapp.com",
  },
});

async function sendMail(from, to, subject, content) {
  try {
    // ✅ generate html and text using mailgen
    const htmlContent = mailGenerator.generate(content);
    const textContent = mailGenerator.generatePlaintext(content);

    await transport.sendMail({
      from,
      to,
      subject,
      text: textContent,
      html: htmlContent,
    });
  } catch (err) {
    console.log("error while sending mail");
    throw new ApiError(
      500,
      err.message || "Something went wrong while sending mail",
    );
  }
}

const createMailgenContent = (
  username,
  intro,
  instructions,
  buttonText,
  link,
) => {
  return {
    body: {
      name: username,
      intro,
      action: {
        instructions,
        button: {
          color: "#22c55e",
          text: buttonText,
          link,
        },
      },
      outro: "Need help? Just reply to this email.",
    },
  };
};

export { sendMail, createMailgenContent };
