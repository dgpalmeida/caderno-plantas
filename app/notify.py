import json
import logging
import threading
import time
import urllib.request
import urllib.error

log = logging.getLogger("notify")


def _post(url, payload):
    req = urllib.request.Request(url, data=json.dumps(payload).encode(), headers={"Content-Type": "application/json", "User-Agent": "CadernoPlantas/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            return {"ok": True, "status": r.status}
    except urllib.error.HTTPError as e:
        return {"ok": False, "status": e.code, "error": e.read().decode(errors="ignore")[:300]}
    except Exception as e:  # noqa: BLE001
        return {"ok": False, "error": str(e)}


def send_telegram(token, chat_id, text):
    return _post(f"https://api.telegram.org/bot{token}/sendMessage", {"chat_id": chat_id, "text": text, "disable_web_page_preview": True})


def send_discord(webhook, text):
    # Discord limita a 2000 caracteres por mensagem
    chunks = [text[i:i + 1900] for i in range(0, len(text), 1900)] or [text]
    res = None
    for c in chunks:
        res = _post(webhook, {"content": c, "username": "Caderno de Plantas"})
        if not res["ok"]:
            break
    return res


def send_all(settings, text):
    out = {}
    if settings.get("telegram_token") and settings.get("telegram_chat_id"):
        out["telegram"] = send_telegram(settings["telegram_token"], settings["telegram_chat_id"], text)
    if settings.get("discord_webhook"):
        out["discord"] = send_discord(settings["discord_webhook"], text)
    return out


_started = False


def start_scheduler(tick, interval=60):
    global _started
    if _started:
        return
    _started = True

    def loop():
        time.sleep(5)
        while True:
            try:
                tick()
            except Exception:  # noqa: BLE001
                log.exception("Erro no agendador de lembretes")
            time.sleep(interval)

    threading.Thread(target=loop, daemon=True, name="lembretes").start()
