// Exercise the real web UI with a dedicated local account. Keep its cookies
// between authorizations, just as the system browser would.
const { BrowserWindow } = require("electron");
const assert = require("node:assert/strict");

module.exports = async function browserLogin(url, email, password, getCode) {
  const origin = new URL(url).origin;
  assert.ok(
    ["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname),
  );
  const win = new BrowserWindow({
    show: false,
    webPreferences: { partition: "hightex-login-test", sandbox: true },
  });
  const contents = win.webContents;
  contents.session.webRequest.onBeforeRequest((details, done) => {
    done({ cancel: new URL(details.url).origin !== origin });
  });
  contents.on("will-navigate", (event, next) => {
    if (new URL(next).origin !== origin) event.preventDefault();
  });
  const run = (code) => contents.executeJavaScript(code, true);
  async function until(condition, stage) {
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
      if (await run("Boolean(" + condition + ")").catch(() => false)) return;
      await new Promise((resolve) => setTimeout(resolve, 75));
    }
    throw Error("Login timed out during " + stage);
  }
  async function fill(id, value) {
    assert.equal(new URL(contents.getURL()).origin, origin);
    await run(`(() => {
      const input = document.getElementById(${JSON.stringify(id)});
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(value)});
      input.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
  }
  const consent =
    "document.querySelector(\"form[action$='/auth/desktop/approve'] button\")";
  try {
    await win.loadURL(url);
    await until('document.getElementById("password") || ' + consent, "login");
    if (await run('!!document.getElementById("password")')) {
      await fill("email", email);
      await fill("password", password);
      await run('document.getElementById("password").form.requestSubmit()');
      await until('document.getElementById("code")', "two-factor");
      const setup = await run(
        '!!document.querySelector("form svg") && !!document.querySelector("form pre")',
      );
      await fill("code", await getCode(setup, run));
      if (setup)
        await run(
          'document.querySelector("form input[type=checkbox]").click()',
        );
      await run('document.getElementById("code").form.requestSubmit()');
    }
    await until(consent, "authorization");
    await run(consent + ".click()");
    await until('document.getElementById("open-desktop")', "callback");
    const callback = await run('document.getElementById("open-desktop").href');
    assert.ok(callback.startsWith("hightex://auth/callback?"));
    return callback;
  } finally {
    win.destroy();
  }
};
