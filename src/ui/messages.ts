import { LANGS, type Lang, type LocalizedText, type ResolvedIdpConfig } from "../config.js";

const en = {
  language: "English",
  navLanguage: "Language",
  email: "Email",
  password: "Password",
  newPassword: "New password",
  repeatPassword: "Repeat the password",
  passwordHint: "Use at least {min} characters.",
  name: "Your name",
  or: "or",
  terms: "Terms",
  privacy: "Privacy",
  support: "Support",
  backToSignIn: "Back to sign-in",

  signInTitle: "Sign in",
  signInSubmit: "Sign in",
  signInPasskey: "Use a passkey",
  signInGoogle: "Continue with Google",
  signInForgot: "I don't know my password",
  signInCreate: "Create an account",

  signUpTitle: "Create an account",
  signUpSubmit: "Create account",
  signUpHaveAccount: "I already have an account",

  forgotTitle: "Get a new password",
  forgotIntro: "Enter your address and we will send you a link for setting a new password.",
  forgotSubmit: "Send the link",
  forgotDone: "If there is an account for this address, a link is on its way. It works for 15 minutes.",

  resetTitle: "Set a new password",
  resetSubmit: "Save the password",
  resetDone: "Your password is saved. You can sign in with it now.",

  consentTitle: "Allow access?",
  consentIntro: "{app} wants to use your {brand} account.",
  consentReturn: "You will be sent to",
  consentResource: "It will work with",
  consentScopes: "It will be able to",
  consentAllow: "Allow",
  consentDeny: "Don't allow",
  scopeOpenid: "Recognize you by your {brand} account",
  scopeProfile: "See your name",
  scopeEmail: "See your email address",
  scopeOffline: "Stay connected while you are away",

  accountTitle: "Your account",
  accountId: "Account ID",
  accountSignOut: "Sign out",
  passkeysTitle: "Passkeys",
  passkeysIntro: "A passkey signs you in with your fingerprint, face or device PIN instead of a password.",
  passkeysNone: "You have no passkeys.",
  passkeysFailed: "Your passkeys could not be loaded. Reload the page.",
  passkeyUnnamed: "Unnamed passkey",
  passkeyName: "Name of the new passkey",
  passkeyAdd: "Add a passkey",
  passkeyRemove: "Remove",
  passkeyRemoveConfirm: "Remove this passkey? It will stop working for sign-in.",

  errorTitle: "This did not work",
  errorNotFound: "There is no such page.",
  errorRequest: "The request is damaged or too old. Go back to the application and start again.",
  errorSignedOut: "You are signed out. Go back to the application and start again.",

  failGeneric: "Something went wrong. Try again.",
  failOffline: "The server cannot be reached. Check your connection and try again.",
  failTooMany: "Too many attempts. Wait a minute and try again.",
  failCredentials: "The email or the password is not right.",
  failNotAllowed: "This address has no access here.",
  failMismatch: "The passwords are not the same.",
  failPasswordShort: "The password is too short.",
  failPasswordLong: "The password is too long.",
  failLink: "This link no longer works. Ask for a new one.",
  failGoogle: "Google sign-in did not finish. Try again.",
  failGoogleUnverified: "There already is an account with this address, but nobody has confirmed the address yet. Set a new password first, then use Google.",
  failPasskey: "The passkey was not accepted. Try again or sign in another way.",
  failPasskeyUnsupported: "This browser cannot use passkeys.",
  failPasskeyFresh: "For safety, sign out and sign in again before adding a passkey.",
  failPasskeyExists: "This device already has a passkey for your account.",

  verifySent: "We sent you an email with a link. Open it to confirm your address and finish signing up.",
  verifyPassword: "Enter the password you chose when you signed up. That confirms your address and signs you in. If it does not work, set a new password.",
  verifyNeeded: "Confirm your address first. We sent you a new link.",

  mailIgnore: "If you did not ask for this email, ignore it.",
  mailVerifySubject: "{brand}: confirm your email address",
  mailVerifyBody: "Open the link and sign in to confirm the email address of your {brand} account. It works for 24 hours. Only confirm a sign-up that you started yourself.",
  mailVerifyAction: "Confirm the address",
  mailResetSubject: "{brand}: new password",
  mailResetBody: "Open the link to set a new password. It works once, for 15 minutes.",
  mailResetAction: "Set a new password",
  mailExistingSubject: "{brand}: you already have an account",
  mailExistingBody: "Somebody tried to sign up with your address, but it already has an account. If it was you, sign in, or set a new password if you don't know it.",
  mailExistingAction: "Set a new password",
};
export type Messages = typeof en;

const cs: Messages = {
  language: "Čeština",
  navLanguage: "Jazyk",
  email: "E-mail",
  password: "Heslo",
  newPassword: "Nové heslo",
  repeatPassword: "Heslo ještě jednou",
  passwordHint: "Použijte alespoň {min} znaků.",
  name: "Vaše jméno",
  or: "nebo",
  terms: "Podmínky",
  privacy: "Soukromí",
  support: "Podpora",
  backToSignIn: "Zpět na přihlášení",

  signInTitle: "Přihlášení",
  signInSubmit: "Přihlásit",
  signInPasskey: "Použít přístupový klíč",
  signInGoogle: "Pokračovat přes Google",
  signInForgot: "Neznám své heslo",
  signInCreate: "Vytvořit účet",

  signUpTitle: "Nový účet",
  signUpSubmit: "Vytvořit účet",
  signUpHaveAccount: "Účet už mám",

  forgotTitle: "Získat nové heslo",
  forgotIntro: "Napište svou adresu a pošleme vám odkaz, přes který si nastavíte nové heslo.",
  forgotSubmit: "Poslat odkaz",
  forgotDone: "Pokud k této adrese patří účet, odkaz je na cestě. Platí 15 minut.",

  resetTitle: "Nastavit nové heslo",
  resetSubmit: "Uložit heslo",
  resetDone: "Heslo je uložené. Můžete se s ním přihlásit.",

  consentTitle: "Povolit přístup?",
  consentIntro: "{app} chce používat váš účet {brand}.",
  consentReturn: "Přesměrujeme vás na",
  consentResource: "Bude pracovat s",
  consentScopes: "Bude moci",
  consentAllow: "Povolit",
  consentDeny: "Nepovolit",
  scopeOpenid: "Poznat vás podle účtu {brand}",
  scopeProfile: "Vidět vaše jméno",
  scopeEmail: "Vidět vaši e-mailovou adresu",
  scopeOffline: "Zůstat připojená, i když tu nejste",

  accountTitle: "Váš účet",
  accountId: "ID účtu",
  accountSignOut: "Odhlásit",
  passkeysTitle: "Přístupové klíče",
  passkeysIntro: "S přístupovým klíčem se přihlásíte otiskem prstu, obličejem nebo PINem zařízení místo hesla.",
  passkeysNone: "Nemáte žádný přístupový klíč.",
  passkeysFailed: "Přístupové klíče se nepodařilo načíst. Načtěte stránku znovu.",
  passkeyUnnamed: "Nepojmenovaný klíč",
  passkeyName: "Název nového klíče",
  passkeyAdd: "Přidat přístupový klíč",
  passkeyRemove: "Odebrat",
  passkeyRemoveConfirm: "Odebrat tento přístupový klíč? Přestane fungovat pro přihlášení.",

  errorTitle: "Tohle se nepovedlo",
  errorNotFound: "Taková stránka neexistuje.",
  errorRequest: "Požadavek je poškozený nebo příliš starý. Vraťte se do aplikace a začněte znovu.",
  errorSignedOut: "Jste odhlášeni. Vraťte se do aplikace a začněte znovu.",

  failGeneric: "Něco se nepovedlo. Zkuste to znovu.",
  failOffline: "Server není dostupný. Zkontrolujte připojení a zkuste to znovu.",
  failTooMany: "Příliš mnoho pokusů. Počkejte minutu a zkuste to znovu.",
  failCredentials: "E-mail nebo heslo nesouhlasí.",
  failNotAllowed: "Tato adresa sem nemá přístup.",
  failMismatch: "Hesla nejsou stejná.",
  failPasswordShort: "Heslo je moc krátké.",
  failPasswordLong: "Heslo je moc dlouhé.",
  failLink: "Odkaz už neplatí. Nechte si poslat nový.",
  failGoogle: "Přihlášení přes Google se nedokončilo. Zkuste to znovu.",
  failGoogleUnverified: "Účet s touto adresou už existuje, ale adresu zatím nikdo nepotvrdil. Nejdřív si nastavte nové heslo, pak použijte Google.",
  failPasskey: "Přístupový klíč nebyl přijat. Zkuste to znovu nebo se přihlaste jinak.",
  failPasskeyUnsupported: "Tento prohlížeč přístupové klíče neumí.",
  failPasskeyFresh: "Z bezpečnostních důvodů se před přidáním klíče odhlaste a znovu přihlaste.",
  failPasskeyExists: "Toto zařízení už přístupový klíč k vašemu účtu má.",

  verifySent: "Poslali jsme vám e-mail s odkazem. Otevřete ho, tím adresu potvrdíte a dokončíte registraci.",
  verifyPassword: "Zadejte heslo, které jste si zvolili při registraci. Tím adresu potvrdíte a přihlásíte se. Pokud nefunguje, nastavte si nové heslo.",
  verifyNeeded: "Nejdřív potvrďte svou adresu. Poslali jsme vám nový odkaz.",

  mailIgnore: "Pokud jste o tento e-mail nežádali, ignorujte ho.",
  mailVerifySubject: "{brand}: potvrďte e-mailovou adresu",
  mailVerifyBody: "Otevřete odkaz a přihlaste se, tím potvrdíte e-mailovou adresu svého účtu {brand}. Odkaz platí 24 hodin. Potvrďte jen registraci, kterou jste sami začali.",
  mailVerifyAction: "Potvrdit adresu",
  mailResetSubject: "{brand}: nové heslo",
  mailResetBody: "Otevřením odkazu si nastavíte nové heslo. Odkaz platí 15 minut a funguje jen jednou.",
  mailResetAction: "Nastavit nové heslo",
  mailExistingSubject: "{brand}: účet už máte",
  mailExistingBody: "Někdo se chtěl zaregistrovat s vaší adresou, ale ta už účet má. Pokud jste to byli vy, přihlaste se, nebo si nastavte nové heslo, pokud ho neznáte.",
  mailExistingAction: "Nastavit nové heslo",
};
const dictionaries: Record<Lang, Messages> = { en, cs };

/** Messages with the instance's overrides, brand name and password length filled in. */
export function messagesFor(config: ResolvedIdpConfig, lang: Lang): Messages {
  const values: Record<string, string> = { brand: config.brand.name, min: String(config.login.password.minLength) };
  const entries = Object.entries({ ...dictionaries[lang], ...config.messages?.[lang] });
  return Object.fromEntries(entries.map(([key, text]) => [key, text.replace(/\{(brand|min)\}/g, (_match, name) => values[name])])) as Messages;
}

export function localize(text: LocalizedText | undefined, lang: Lang): string {
  if (text === undefined || typeof text === "string") return text ?? "";
  return text[lang] ?? LANGS.map(other => text[other]).find(value => value !== undefined) ?? "";
}

export const LANG_COOKIE = "idp_lang";

/** The language picked on the page, then the remembered one, then the browser's. */
export function resolveLang(config: ResolvedIdpConfig, request?: Request): Lang {
  const known = (value: string | null | undefined) => config.locales.find(lang => lang === value);
  if (!request) return config.locales[0];
  const remembered = (request.headers.get("cookie") ?? "").split(";").map(pair => pair.trim().split("=")).find(([name]) => name === LANG_COOKIE);
  const preferred = (request.headers.get("accept-language") ?? "").split(",")
    .map(item => ({ lang: item.trim().slice(0, 2).toLowerCase(), weight: Number(/;\s*q=([\d.]+)/.exec(item)?.[1] ?? 1) }))
    .sort((a, b) => b.weight - a.weight)
    .map(item => known(item.lang)).find(Boolean);
  return known(new URL(request.url).searchParams.get("lang")) ?? known(remembered?.[1]) ?? preferred ?? config.locales[0];
}
