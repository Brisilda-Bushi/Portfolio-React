import { useState, useRef, useEffect } from "react";
import { motion } from "framer-motion";
import emailjs from "@emailjs/browser";
import { styles } from "../styles";
import { EarthCanvas } from "./canvas";
import { SectionWrapper } from "../hoc";
import { slideIn } from "../utils/motion";
import { checkEmail } from "../utils/validateEmail";
import {
  serviceEmail,
  templateEmail,
  personalEmail,
  keyEmail,
  recaptchaSiteKey
} from "../../config";
import { toast } from "react-toastify";
import { useTranslation } from "react-i18next";

const RECAPTCHA_SRC = "https://www.google.com/recaptcha/api.js?render=explicit";
const SEND_THROTTLE_MS = 60 * 1000;
// Google won't accept localhost as a key domain, so skip reCAPTCHA in `yarn dev`
const recaptchaEnabled = !import.meta.env.DEV;

const toastOptions = {
  position: "top-center",
  autoClose: 5000,
  hideProgressBar: true,
  closeOnClick: true,
  pauseOnHover: true,
  draggable: true,
  progress: undefined,
  theme: "dark"
};

const emptyForm = { name: "", email: "", message: "" };

// Load the reCAPTCHA script once, shared by every render of the form
let recaptchaLoader;
const loadRecaptcha = () => {
  if (window.grecaptcha?.render) return Promise.resolve(window.grecaptcha);
  if (!recaptchaLoader) {
    recaptchaLoader = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = RECAPTCHA_SRC;
      script.async = true;
      script.defer = true;
      script.onload = () =>
        window.grecaptcha.ready(() => resolve(window.grecaptcha));
      script.onerror = () => {
        recaptchaLoader = undefined;
        reject(new Error("Failed to load reCAPTCHA"));
      };
      document.head.appendChild(script);
    });
  }
  return recaptchaLoader;
};

const Contact = () => {
  const formRef = useRef();
  const recaptchaRef = useRef(null);
  const widgetIdRef = useRef(null);
  const [form, setForm] = useState(emptyForm);
  // Honeypot: hidden from people, bots tend to fill every field
  const [website, setWebsite] = useState("");
  const [captchaToken, setCaptchaToken] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!recaptchaEnabled) return;
    if (!recaptchaSiteKey) {
      console.error("VITE_RECAPTCHA_SITE_KEY is not set");
      return;
    }
    let cancelled = false;
    loadRecaptcha()
      .then((grecaptcha) => {
        if (cancelled || !recaptchaRef.current || widgetIdRef.current !== null)
          return;
        widgetIdRef.current = grecaptcha.render(recaptchaRef.current, {
          sitekey: recaptchaSiteKey,
          theme: "dark",
          callback: (token) => setCaptchaToken(token),
          "expired-callback": () => setCaptchaToken(""),
          "error-callback": () => setCaptchaToken("")
        });
      })
      .catch((error) => console.error(error));
    return () => {
      cancelled = true;
    };
  }, []);

  // A reCAPTCHA token can only be verified once, so reset after every attempt
  const resetCaptcha = () => {
    if (widgetIdRef.current !== null) {
      window.grecaptcha?.reset(widgetIdRef.current);
    }
    setCaptchaToken("");
  };

  const handleChange = (e) => {
    const { name, value } = e.target;

    setForm({ ...form, [name]: value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (website) {
      // Bot filled the honeypot: pretend it worked, send nothing
      toast.success(
        "Thank you, I will get back to you as soon as possible!",
        toastOptions
      );
      setForm(emptyForm);
      setWebsite("");
      return;
    }

    if (recaptchaEnabled && !captchaToken) {
      toast.error("Please confirm that you are not a robot.", toastOptions);
      return;
    }

    setLoading(true);

    const emailStatus = await checkEmail(form.email);
    if (emailStatus !== "ok") {
      setLoading(false);
      toast.error(
        emailStatus === "invalid-format"
          ? "Please enter a valid email address."
          : "This email address can't receive emails. Please check it for typos.",
        toastOptions
      );
      return;
    }

    emailjs
      .send(
        serviceEmail,
        templateEmail,
        {
          from_name: form.name.trim(),
          to_name: "Brisilda",
          from_email: form.email.trim(),
          to_email: personalEmail,
          message: form.message.trim(),
          ...(recaptchaEnabled && { "g-recaptcha-response": captchaToken })
        },
        {
          publicKey: keyEmail,
          blockHeadless: true,
          limitRate: { id: "contact-form", throttle: SEND_THROTTLE_MS }
        }
      )
      .then(
        () => {
          setLoading(false);
          resetCaptcha();
          toast.success(
            "Thank you, I will get back to you as soon as possible!",
            toastOptions
          );
          setForm(emptyForm);
        },
        (error) => {
          setLoading(false);
          resetCaptcha();
          console.error(error);
          toast.error(
            error?.status === 429
              ? "Please wait a minute before sending another message."
              : "Something went wrong. Try again later!",
            toastOptions
          );
        }
      );
  };

  const { t } = useTranslation();

  return (
    <div className="xl:mt-12 xl:flex-row flex-col-reverse flex gap-10 overflow-hidden">
      <motion.div
        variants={slideIn("left", "tween", 0.2, 1)}
        className="flex-[0.75] bg-black-100 p-8 rounded-2xl"
      >
        <p className={styles.sectionSubText}>{t("Get in touch")}</p>
        <h3 className={styles.sectionHeadText}>{t("Contact.")}</h3>
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          className="mt-12 flex flex-col gap-8"
        >
          <label className="flex flex-col">
            <span className="text-white font-medium mb-4">
              {t("Your Name")}
            </span>
            <input
              type="text"
              name="name"
              required
              maxLength={100}
              value={form.name}
              onChange={handleChange}
              placeholder={t("What's your name?")}
              className="bg-tertiary py-4 px-6 placeholder:text-secondary text-white rounded-lg outlined-none border-none font-medium"
            />
          </label>
          <label className="flex flex-col">
            <span className="text-white font-medium mb-4">
              {t("Your Email")}
            </span>
            <input
              type="email"
              name="email"
              required
              maxLength={254}
              value={form.email}
              onChange={handleChange}
              placeholder={t("What's your email?")}
              className="bg-tertiary py-4 px-6 placeholder:text-secondary text-white rounded-lg outlined-none border-none font-medium"
            />
          </label>
          <label className="flex flex-col">
            <span className="text-white font-medium mb-4">
              {t("Your Message")}
            </span>
            <textarea
              rows="7"
              name="message"
              required
              maxLength={5000}
              value={form.message}
              onChange={handleChange}
              placeholder={t("What do you want to say?")}
              className="bg-tertiary py-4 px-6 placeholder:text-secondary text-white rounded-lg outlined-none border-none font-medium"
            />
          </label>

          <input
            type="text"
            name="website"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            className="absolute -left-[9999px] w-px h-px opacity-0"
          />

          {recaptchaEnabled && <div ref={recaptchaRef} />}

          <button
            type="submit"
            disabled={loading}
            className="bg-tertiary py-3 px-8 outline-none w-fit text-white font-bold shadow-md shadow-primary rounded-xl"
          >
            {loading ? t("Sending...") : t("Send")}
          </button>
        </form>
      </motion.div>
      <motion.div
        variants={slideIn("right", "tween", 0.2, 1)}
        className="xl:flex-1 xl:h-auto md:h-[550px] h-[350px]"
      >
        <EarthCanvas />
      </motion.div>
    </div>
  );
};

export default SectionWrapper(Contact, "contact");
