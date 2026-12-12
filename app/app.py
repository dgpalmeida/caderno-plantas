import re
import tempfile
import zipfile
import shutil
import os
import sqlite3
import uuid
import json
from datetime import date, datetime, timedelta
from io import BytesIO

from flask import Flask, request, jsonify, send_from_directory, g, abort, Response, send_file
from PIL import Image, ImageOps

DATA_DIR = os.environ.get("DATA_DIR", "/data")
UPLOAD_DIR = os.path.join(DATA_DIR, "uploads")
DB_PATH = os.path.join(DATA_DIR, "plantas.db")
os.makedirs(UPLOAD_DIR, exist_ok=True)

app = Flask(__name__, static_folder="static", static_url_path="/static")
app.config["MAX_CONTENT_LENGTH"] = 25 * 1024 * 1024

SCHEMA = """
CREATE TABLE IF NOT EXISTS plants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  scientific_name TEXT, family TEXT, category TEXT,
  location TEXT, environment TEXT, light TEXT,
  watering_interval_days INTEGER, watering_notes TEXT,
  humidity TEXT, temperature TEXT,
  substrate TEXT, pot TEXT,
  fertilizer_type TEXT, fertilizing_interval_days INTEGER,
  pruning_notes TEXT, pruning_interval_days INTEGER,
  flowering_season TEXT, propagation TEXT,
  difficulty TEXT, toxic_pets TEXT,
  origin TEXT, price REAL, acquired_at TEXT, size_at_acquisition TEXT,
  status TEXT DEFAULT 'viva',
  death_date TEXT, death_cause TEXT, death_lessons TEXT,
  notes TEXT, photo TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  plant_id INTEGER NOT NULL REFERENCES plants(id) ON DELETE CASCADE,
  type TEXT NOT NULL, date TEXT NOT NULL,
  product TEXT, quantity TEXT, notes TEXT, photo TEXT, plan_id INTEGER,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS events_photo_date ON events(plant_id, date DESC, id DESC)
WHERE photo IS NOT NULL AND photo != '';
CREATE TABLE IF NOT EXISTS issues (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  plant_id INTEGER NOT NULL REFERENCES plants(id) ON DELETE CASCADE,
  title TEXT NOT NULL, type TEXT, symptoms TEXT,
  detected_at TEXT, diagnosis TEXT, solution TEXT, result TEXT,
  status TEXT DEFAULT 'aberto', resolved_at TEXT, photo TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS fert_plans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  plant_id INTEGER NOT NULL REFERENCES plants(id) ON DELETE CASCADE,
  fertilizer TEXT NOT NULL, dose TEXT, interval_days INTEGER NOT NULL,
  start_date TEXT, months TEXT, notes TEXT, active INTEGER DEFAULT 1,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS wishlist (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL, scientific_name TEXT, category TEXT,
  priority TEXT DEFAULT 'média', est_price REAL,
  where_to_buy TEXT, link TEXT,
  light TEXT, watering TEXT, humidity TEXT, temperature TEXT,
  substrate TEXT, pot TEXT, final_size TEXT,
  difficulty TEXT, toxic_pets TEXT,
  planned_location TEXT, reason TEXT, care_notes TEXT, notes TEXT,
  photo TEXT, status TEXT DEFAULT 'desejada', plant_id INTEGER,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
"""

PLANT_FIELDS = ["name", "scientific_name", "family", "category", "location", "environment", "light",
                "watering_interval_days", "watering_notes", "humidity", "temperature", "substrate", "pot",
                "fertilizer_type", "fertilizing_interval_days", "pruning_notes", "pruning_interval_days",
                "flowering_season", "propagation", "difficulty", "toxic_pets", "origin", "price",
                "acquired_at", "size_at_acquisition", "status", "death_date", "death_cause",
                "death_lessons", "notes"]
EVENT_FIELDS = ["type", "date", "product", "quantity", "notes", "plan_id"]
PLAN_FIELDS = ["fertilizer", "dose", "interval_days", "start_date", "months", "notes", "active"]
ISSUE_FIELDS = ["title", "type", "symptoms", "detected_at", "diagnosis", "solution", "result",
                "status", "resolved_at"]
WISH_FIELDS = ["name", "scientific_name", "category", "priority", "est_price", "where_to_buy", "link",
               "light", "watering", "humidity", "temperature", "substrate", "pot", "final_size",
               "difficulty", "toxic_pets", "planned_location", "reason", "care_notes", "notes", "status"]
INT_FIELDS = {"watering_interval_days", "fertilizing_interval_days", "pruning_interval_days", "interval_days", "plan_id", "active"}
REAL_FIELDS = {"price", "est_price"}


def db():
    if "db" not in g:
        g.db = sqlite3.connect(DB_PATH)
        g.db.row_factory = sqlite3.Row
        g.db.execute("PRAGMA foreign_keys = ON")
    return g.db


@app.teardown_appcontext
def close_db(_):
    d = g.pop("db", None)
    if d is not None:
        d.close()


def init_db():
    con = sqlite3.connect(DB_PATH)
    con.executescript(SCHEMA)
    if "water_review" not in {r[1] for r in con.execute("PRAGMA table_info(plants)")}:
        con.execute("ALTER TABLE plants ADD COLUMN water_review TEXT")
    con.commit()
    con.close()


init_db()


def clean(form, fields):
    out = {}
    for f in fields:
        if f not in form:
            continue
        v = form.get(f)
        v = v.strip() if isinstance(v, str) else v
        if v == "" or v is None:
            out[f] = None
        elif f in INT_FIELDS:
            try:
                out[f] = int(float(v))
            except ValueError:
                out[f] = None
        elif f in REAL_FIELDS:
            try:
                out[f] = float(str(v).replace(",", "."))
            except ValueError:
                out[f] = None
        else:
            out[f] = v
    return out


def save_photo(file):
    if not file or not file.filename:
        return None
    try:
        img = Image.open(file.stream)
        img = ImageOps.exif_transpose(img)
        img = img.convert("RGB")
        img.thumbnail((1600, 1600))
        name = f"{uuid.uuid4().hex}.jpg"
        img.save(os.path.join(UPLOAD_DIR, name), "JPEG", quality=85, optimize=True)
        return name
    except Exception:
        abort(400, "Imagem inválida")


def delete_photo(name):
    if name:
        p = os.path.join(UPLOAD_DIR, os.path.basename(name))
        if os.path.exists(p):
            os.remove(p)


def row(r):
    return dict(r) if r else None


def last_event(plant_id, etype):
    r = db().execute("SELECT date FROM events WHERE plant_id=? AND type=? ORDER BY date DESC, id DESC LIMIT 1",
                     (plant_id, etype)).fetchone()
    return r["date"] if r else None


def due_info(last, interval, fallback):
    if not interval:
        return None
    base = last or fallback
    if not base:
        return None
    try:
        d = datetime.strptime(base[:10], "%Y-%m-%d").date()
    except ValueError:
        return None
    nxt = d + timedelta(days=int(interval))
    return {"last": last, "next": nxt.isoformat(), "days_left": (nxt - date.today()).days}


def plan_in_season(plan, today=None):
    months = (plan.get("months") or "").strip()
    if not months:
        return True
    m = (today or date.today()).month
    try:
        return m in {int(x) for x in months.replace(";", ",").split(",") if x.strip()}
    except ValueError:
        return True


def plans_for(plant):
    rows = db().execute("SELECT * FROM fert_plans WHERE plant_id=? ORDER BY id", (plant["id"],)).fetchall()
    out = []
    for r in rows:
        pl = dict(r)
        lr = db().execute("SELECT date FROM events WHERE plan_id=? ORDER BY date DESC, id DESC LIMIT 1", (pl["id"],)).fetchone()
        last = lr["date"] if lr else None
        pl["in_season"] = plan_in_season(pl)
        fallback = pl.get("start_date") or (pl.get("created_at") or "")[:10]
        pl["due"] = due_info(last, pl["interval_days"], fallback) if (pl.get("active") and pl["in_season"]) else None
        pl["last"] = last
        out.append(pl)
    return out


def enrich(p):
    p = dict(p)
    p["water_deferred"] = (p.get("water_review") or "") > date.today().isoformat()
    fallback = p.get("acquired_at")
    p["last_watering"] = last_event(p["id"], "rega")
    p["last_fertilizing"] = last_event(p["id"], "adubação")
    p["last_pruning"] = last_event(p["id"], "poda")
    p["last_repotting"] = last_event(p["id"], "replantio")
    if p.get("status") in ("morta", "doada"):
        p["water_due"] = p["fert_due"] = p["prune_due"] = None
    else:
        p["water_due"] = due_info(p["last_watering"], p.get("watering_interval_days"), fallback)
        p["fert_due"] = None
        p["prune_due"] = due_info(p["last_pruning"], p.get("pruning_interval_days"), fallback)
    p["plans"] = plans_for(p) if p.get("status") not in ("morta", "doada") else []
    if p.get("status") not in ("morta", "doada"):
        dues = [pl["due"] for pl in p["plans"] if pl["due"]]
        if dues:
            p["fert_due"] = min(dues, key=lambda d: d["days_left"])
        elif not p["plans"]:
            p["fert_due"] = due_info(p["last_fertilizing"], p.get("fertilizing_interval_days"), fallback)
    p["open_issues"] = db().execute("SELECT COUNT(*) c FROM issues WHERE plant_id=? AND status!='resolvido'",
                                    (p["id"],)).fetchone()["c"]
    return p


# ---------- Pages ----------
@app.route("/")
def index():
    return send_from_directory(app.static_folder, "index.html")


@app.route("/uploads/<path:name>")
def uploads(name):
    return send_from_directory(UPLOAD_DIR, os.path.basename(name), max_age=31536000)


@app.route("/health")
def health():
    return {"ok": True}


# ---------- Plants ----------
@app.post("/api/plants/<int:pid>/water-review")
def defer_water(pid):
    tomorrow = (date.today() + timedelta(days=1)).isoformat()
    if not db().execute("UPDATE plants SET water_review=? WHERE id=?", (tomorrow, pid)).rowcount:
        abort(404)
    db().commit()
    return jsonify(ok=True)


@app.get("/api/plants")
def list_plants():
    rows = db().execute("""
        SELECT plants.*, COALESCE((
            SELECT photo FROM events
            WHERE plant_id = plants.id AND photo IS NOT NULL AND photo != ''
            ORDER BY date DESC, id DESC LIMIT 1
        ), plants.photo) AS cover_photo
        FROM plants ORDER BY CASE WHEN status IN ('morta','doada') THEN 1 ELSE 0 END, name COLLATE NOCASE
    """).fetchall()
    return jsonify([enrich(r) for r in rows])


@app.get("/api/plants/<int:pid>")
def get_plant(pid):
    p = db().execute("SELECT * FROM plants WHERE id=?", (pid,)).fetchone()
    if not p:
        abort(404)
    p = enrich(p)
    p["events"] = [row(r) for r in db().execute("SELECT * FROM events WHERE plant_id=? ORDER BY date DESC, id DESC", (pid,))]
    p["issues"] = [row(r) for r in db().execute("SELECT * FROM issues WHERE plant_id=? ORDER BY CASE WHEN status='resolvido' THEN 1 ELSE 0 END, detected_at DESC, id DESC", (pid,))]
    return jsonify(p)


@app.post("/api/plants")
def create_plant():
    data = clean(request.form, PLANT_FIELDS)
    if not data.get("name"):
        abort(400, "Nome é obrigatório")
    photo = save_photo(request.files.get("photo"))
    from_wish = request.form.get("from_wish")
    if not photo and from_wish:
        w = db().execute("SELECT photo FROM wishlist WHERE id=?", (from_wish,)).fetchone()
        if w and w["photo"]:
            src = os.path.join(UPLOAD_DIR, w["photo"])
            if os.path.exists(src):
                photo = f"{uuid.uuid4().hex}.jpg"
                with open(src, "rb") as a, open(os.path.join(UPLOAD_DIR, photo), "wb") as b:
                    b.write(a.read())
    data["photo"] = photo
    cols = ",".join(data.keys())
    q = ",".join("?" * len(data))
    cur = db().execute(f"INSERT INTO plants ({cols}) VALUES ({q})", list(data.values()))
    pid = cur.lastrowid
    if data.get("fertilizer_type") and data.get("fertilizing_interval_days"):
        db().execute("INSERT INTO fert_plans (plant_id, fertilizer, dose, interval_days, start_date) VALUES (?,?,?,?,?)",
                     (pid, data["fertilizer_type"], request.form.get("fert_dose") or None,
                      data["fertilizing_interval_days"], date.today().isoformat()))
        db().execute("UPDATE plants SET fertilizing_interval_days=NULL WHERE id=?", (pid,))
    if from_wish:
        db().execute("UPDATE wishlist SET status='adquirida', plant_id=? WHERE id=?", (pid, from_wish))
    db().commit()
    return jsonify({"id": pid}), 201


@app.put("/api/plants/<int:pid>")
def update_plant(pid):
    p = db().execute("SELECT * FROM plants WHERE id=?", (pid,)).fetchone()
    if not p:
        abort(404)
    data = clean(request.form, PLANT_FIELDS)
    photo = save_photo(request.files.get("photo"))
    if photo:
        delete_photo(p["photo"])
        data["photo"] = photo
    elif request.form.get("remove_photo") == "1":
        delete_photo(p["photo"])
        data["photo"] = None
    if data:
        sets = ",".join(f"{k}=?" for k in data)
        db().execute(f"UPDATE plants SET {sets}, updated_at=CURRENT_TIMESTAMP WHERE id=?", [*data.values(), pid])
        db().commit()
    return jsonify({"ok": True})


@app.delete("/api/plants/<int:pid>")
def delete_plant(pid):
    p = db().execute("SELECT photo FROM plants WHERE id=?", (pid,)).fetchone()
    if not p:
        abort(404)
    for r in db().execute("SELECT photo FROM events WHERE plant_id=? UNION ALL SELECT photo FROM issues WHERE plant_id=?", (pid, pid)):
        delete_photo(r["photo"])
    delete_photo(p["photo"])
    db().execute("DELETE FROM plants WHERE id=?", (pid,))
    db().commit()
    return jsonify({"ok": True})


# ---------- Events ----------
@app.post("/api/plants/<int:pid>/events")
def create_event(pid):
    data = clean(request.form, EVENT_FIELDS)
    if not data.get("type"):
        abort(400, "Tipo é obrigatório")
    data["date"] = data.get("date") or date.today().isoformat()
    data["plant_id"] = pid
    data["photo"] = save_photo(request.files.get("photo"))
    cols = ",".join(data.keys())
    cur = db().execute(f"INSERT INTO events ({cols}) VALUES ({','.join('?' * len(data))})", list(data.values()))
    db().commit()
    return jsonify({"id": cur.lastrowid}), 201


@app.post("/api/events/quick")
def quick_event():
    body = request.get_json(force=True)
    ids = body.get("plant_ids") or []
    etype = body.get("type", "rega")
    d = body.get("date") or date.today().isoformat()
    for pid in ids:
        db().execute("INSERT INTO events (plant_id,type,date) VALUES (?,?,?)", (pid, etype, d))
    db().commit()
    return jsonify({"ok": True, "count": len(ids)})


@app.put("/api/events/<int:eid>")
def update_event(eid):
    e = db().execute("SELECT * FROM events WHERE id=?", (eid,)).fetchone()
    if not e:
        abort(404)
    data = clean(request.form, EVENT_FIELDS)
    photo = save_photo(request.files.get("photo"))
    if photo:
        delete_photo(e["photo"])
        data["photo"] = photo
    if data:
        db().execute(f"UPDATE events SET {','.join(f'{k}=?' for k in data)} WHERE id=?", [*data.values(), eid])
        db().commit()
    return jsonify({"ok": True})


@app.delete("/api/events/<int:eid>")
def delete_event(eid):
    e = db().execute("SELECT photo FROM events WHERE id=?", (eid,)).fetchone()
    if e:
        delete_photo(e["photo"])
        db().execute("DELETE FROM events WHERE id=?", (eid,))
        db().commit()
    return jsonify({"ok": True})


# ---------- Issues ----------
@app.post("/api/plants/<int:pid>/issues")
def create_issue(pid):
    data = clean(request.form, ISSUE_FIELDS)
    if not data.get("title"):
        abort(400, "Título é obrigatório")
    data["plant_id"] = pid
    data["detected_at"] = data.get("detected_at") or date.today().isoformat()
    data["photo"] = save_photo(request.files.get("photo"))
    cols = ",".join(data.keys())
    cur = db().execute(f"INSERT INTO issues ({cols}) VALUES ({','.join('?' * len(data))})", list(data.values()))
    db().commit()
    return jsonify({"id": cur.lastrowid}), 201


@app.put("/api/issues/<int:iid>")
def update_issue(iid):
    i = db().execute("SELECT * FROM issues WHERE id=?", (iid,)).fetchone()
    if not i:
        abort(404)
    data = clean(request.form, ISSUE_FIELDS)
    if data.get("status") == "resolvido" and not data.get("resolved_at") and not i["resolved_at"]:
        data["resolved_at"] = date.today().isoformat()
    photo = save_photo(request.files.get("photo"))
    if photo:
        delete_photo(i["photo"])
        data["photo"] = photo
    if data:
        db().execute(f"UPDATE issues SET {','.join(f'{k}=?' for k in data)} WHERE id=?", [*data.values(), iid])
        db().commit()
    return jsonify({"ok": True})


@app.delete("/api/issues/<int:iid>")
def delete_issue(iid):
    i = db().execute("SELECT photo FROM issues WHERE id=?", (iid,)).fetchone()
    if i:
        delete_photo(i["photo"])
        db().execute("DELETE FROM issues WHERE id=?", (iid,))
        db().commit()
    return jsonify({"ok": True})


@app.get("/api/issues")
def all_issues():
    rows = db().execute("""SELECT issues.*, plants.name AS plant_name FROM issues
                           JOIN plants ON plants.id = issues.plant_id
                           ORDER BY CASE WHEN issues.status='resolvido' THEN 1 ELSE 0 END, issues.detected_at DESC""").fetchall()
    return jsonify([row(r) for r in rows])


# ---------- Wishlist ----------
@app.get("/api/wishlist")
def list_wish():
    rows = db().execute("""SELECT * FROM wishlist ORDER BY CASE WHEN status='adquirida' THEN 1 ELSE 0 END,
        CASE priority WHEN 'alta' THEN 0 WHEN 'média' THEN 1 ELSE 2 END, name COLLATE NOCASE""").fetchall()
    return jsonify([row(r) for r in rows])


@app.get("/api/wishlist/<int:wid>")
def get_wish(wid):
    w = db().execute("SELECT * FROM wishlist WHERE id=?", (wid,)).fetchone()
    if not w:
        abort(404)
    return jsonify(row(w))


@app.post("/api/wishlist")
def create_wish():
    data = clean(request.form, WISH_FIELDS)
    if not data.get("name"):
        abort(400, "Nome é obrigatório")
    data["photo"] = save_photo(request.files.get("photo"))
    cols = ",".join(data.keys())
    cur = db().execute(f"INSERT INTO wishlist ({cols}) VALUES ({','.join('?' * len(data))})", list(data.values()))
    db().commit()
    return jsonify({"id": cur.lastrowid}), 201


@app.put("/api/wishlist/<int:wid>")
def update_wish(wid):
    w = db().execute("SELECT * FROM wishlist WHERE id=?", (wid,)).fetchone()
    if not w:
        abort(404)
    data = clean(request.form, WISH_FIELDS)
    photo = save_photo(request.files.get("photo"))
    if photo:
        delete_photo(w["photo"])
        data["photo"] = photo
    elif request.form.get("remove_photo") == "1":
        delete_photo(w["photo"])
        data["photo"] = None
    if data:
        db().execute(f"UPDATE wishlist SET {','.join(f'{k}=?' for k in data)} WHERE id=?", [*data.values(), wid])
        db().commit()
    return jsonify({"ok": True})


@app.delete("/api/wishlist/<int:wid>")
def delete_wish(wid):
    w = db().execute("SELECT photo FROM wishlist WHERE id=?", (wid,)).fetchone()
    if w:
        delete_photo(w["photo"])
        db().execute("DELETE FROM wishlist WHERE id=?", (wid,))
        db().commit()
    return jsonify({"ok": True})


# ---------- Fert plans ----------
@app.post("/api/plants/<int:pid>/plans")
def create_plan(pid):
    data = clean(request.form, PLAN_FIELDS)
    if not data.get("fertilizer") or not data.get("interval_days"):
        abort(400, "Informe o adubo e o ciclo em dias")
    data.setdefault("active", 1)
    if data["active"] is None:
        data["active"] = 1
    data["plant_id"] = pid
    cols = ",".join(data.keys())
    cur = db().execute(f"INSERT INTO fert_plans ({cols}) VALUES ({','.join('?' * len(data))})", list(data.values()))
    db().commit()
    return jsonify({"id": cur.lastrowid}), 201


@app.put("/api/plans/<int:plid>")
def update_plan(plid):
    data = clean(request.form, PLAN_FIELDS)
    if "active" not in request.form:
        data["active"] = 0
    if data:
        db().execute(f"UPDATE fert_plans SET {','.join(f'{k}=?' for k in data)} WHERE id=?", [*data.values(), plid])
        db().commit()
    return jsonify({"ok": True})


@app.delete("/api/plans/<int:plid>")
def delete_plan(plid):
    db().execute("UPDATE events SET plan_id=NULL WHERE plan_id=?", (plid,))
    db().execute("DELETE FROM fert_plans WHERE id=?", (plid,))
    db().commit()
    return jsonify({"ok": True})


@app.post("/api/plans/<int:plid>/done")
def plan_done(plid):
    pl = db().execute("SELECT * FROM fert_plans WHERE id=?", (plid,)).fetchone()
    if not pl:
        abort(404)
    d = (request.get_json(silent=True) or {}).get("date") or date.today().isoformat()
    db().execute("INSERT INTO events (plant_id,type,date,product,quantity,plan_id) VALUES (?,?,?,?,?,?)",
                 (pl["plant_id"], "adubação", d, pl["fertilizer"], pl["dose"], plid))
    db().commit()
    return jsonify({"ok": True})


# ---------- Settings / notifications ----------
import notify  # noqa: E402

SETTING_KEYS = ["telegram_token", "telegram_chat_id", "discord_webhook", "notify_hour", "notify_fert",
                "notify_water", "notify_prune", "notify_advance_days", "app_url"]
SECRET_KEYS = {"telegram_token", "discord_webhook"}


def get_settings(con=None):
    con = con or db()
    s = {r["key"]: r["value"] for r in con.execute("SELECT key, value FROM settings")}
    s.setdefault("notify_hour", "08:00")
    s.setdefault("notify_fert", "1")
    s.setdefault("notify_water", "0")
    s.setdefault("notify_prune", "0")
    s.setdefault("notify_advance_days", "0")
    return s


@app.get("/api/settings")
def read_settings():
    s = get_settings()
    out = {k: s.get(k, "") for k in SETTING_KEYS if k not in SECRET_KEYS}
    for k in SECRET_KEYS:
        out[k + "_set"] = bool(s.get(k))
    out["last_sent"] = s.get("last_sent", "")
    out["delivery"] = {k: s.get(k + "_result", "Sem registro") for k in ("telegram", "discord")}
    out["server_time"] = datetime.now().strftime("%d/%m/%Y %H:%M")
    return jsonify(out)


@app.put("/api/settings")
def write_settings():
    body = request.get_json(force=True)
    for k in SETTING_KEYS:
        if k not in body:
            continue
        v = str(body[k]).strip() if body[k] is not None else ""
        if k in SECRET_KEYS and v == "" and not body.get(k + "_clear"):
            continue  # keep existing secret
        db().execute("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", (k, v))
    db().commit()
    return jsonify({"ok": True})


@app.post("/api/notify/test")
def notify_test():
    s = get_settings()
    res = notify.send_all(s, "🌿 Caderno de Plantas: teste de notificação. Se você recebeu isto, está tudo certo.")
    if not res:
        abort(400, "Nenhum canal configurado")
    return jsonify(res)


@app.post("/api/notify/run")
def notify_run():
    s = get_settings()
    if not (s.get("telegram_token") and s.get("telegram_chat_id")) and not s.get("discord_webhook"):
        abort(400, "Nenhum canal configurado")
    msg = build_digest()
    if not msg:
        return jsonify({"sent": False, "message": "Nada pendente para hoje"})
    return jsonify({"sent": True, "result": notify.send_all(get_settings(), msg), "message": msg})


# ---------- Export ----------
TABLES = ("plants", "fert_plans", "events", "issues", "wishlist")


@app.get("/api/backup")
def backup():
    archive = tempfile.TemporaryFile()
    try:
        db().execute("BEGIN IMMEDIATE")
        data = {t: [dict(r) for r in db().execute(f"SELECT * FROM {t}")] for t in TABLES}
        photos = {r["photo"] for rows in data.values() for r in rows if r.get("photo")}
        with zipfile.ZipFile(archive, "w") as z:
            z.writestr("collection.json", json.dumps({"version": 1, "tables": data}))
            for name in photos:
                z.write(os.path.join(UPLOAD_DIR, os.path.basename(name)), "photos/" + name)
        db().commit()
        archive.seek(0)
        return send_file(archive, mimetype="application/zip", as_attachment=True,
                         download_name=f"caderno-{date.today()}.zip")
    except Exception:
        archive.close()
        raise


@app.before_request
def restore_size_limit():
    if request.endpoint == "restore":
        request.max_content_length = 512 * 1024 * 1024


@app.post("/api/restore")
def restore():
    upload = request.files.get("backup")
    if not upload:
        abort(400, "Selecione um ZIP.")
    created = []
    previous_photos = set()
    try:
        with zipfile.ZipFile(upload.stream) as z:
            if sum(i.file_size for i in z.infolist()) > 512 * 1024 * 1024:
                raise ValueError()
            manifest = json.loads(z.read("collection.json"))
            data = manifest["tables"]
            if manifest["version"] != 1 or set(data) != set(TABLES):
                raise ValueError()
            photos = {}
            for table in TABLES:
                allowed = {r[1] for r in db().execute(f"PRAGMA table_info({table})")}
                for item in data[table]:
                    if not isinstance(item, dict) or "id" not in item or set(item) - allowed:
                        raise ValueError()
                    name = item.get("photo")
                    if name:
                        if not re.fullmatch(r"[0-9a-f]{32}\.jpg", name):
                            raise ValueError()
                        z.getinfo("photos/" + name)
                        photos.setdefault(name, uuid.uuid4().hex + ".jpg")
            counts = {t: len(data[t]) for t in TABLES}
            if request.form.get("apply") != "1":
                return jsonify(counts=counts, photos=len(photos))
            with db():
                db().execute("BEGIN IMMEDIATE")
                for table in ("plants", "events", "issues", "wishlist"):
                    previous_photos.update(r[0] for r in db().execute(f"SELECT photo FROM {table} WHERE photo IS NOT NULL"))
                for table in reversed(TABLES):
                    db().execute(f"DELETE FROM {table}")
                for old, new in photos.items():
                    path = os.path.join(UPLOAD_DIR, new)
                    with z.open("photos/" + old) as src, open(path, "xb") as dst:
                        created.append(path)
                        shutil.copyfileobj(src, dst)
                    with Image.open(path) as img:
                        if img.format != "JPEG":
                            raise ValueError()
                        img.verify()
                for table in TABLES:
                    for item in data[table]:
                        if item.get("photo"):
                            item["photo"] = photos[item["photo"]]
                        cols = ",".join(item)
                        marks = ",".join("?" for _ in item)
                        db().execute(f"INSERT INTO {table} ({cols}) VALUES ({marks})", list(item.values()))
            created.clear()
            for name in previous_photos:
                try:
                    delete_photo(name)
                except OSError:
                    app.logger.warning("Foto antiga não pôde ser removida")
            return jsonify(ok=True)
    except (ValueError, TypeError, KeyError, AttributeError, zipfile.BadZipFile, sqlite3.IntegrityError, OSError, RuntimeError):
        abort(400, "Arquivo inválido ou incompleto.")
    finally:
        for path in created:
            os.remove(path)


@app.get("/api/export")
def export():
    out = {t: [row(r) for r in db().execute(f"SELECT * FROM {t}")] for t in ("plants", "events", "issues", "fert_plans", "wishlist")}
    out["exported_at"] = datetime.now().isoformat()
    return Response(json.dumps(out, ensure_ascii=False, indent=2), mimetype="application/json",
                    headers={"Content-Disposition": f"attachment; filename=caderno-plantas-{date.today()}.json"})


@app.errorhandler(400)
@app.errorhandler(404)
def err(e):
    return jsonify({"error": getattr(e, "description", str(e))}), e.code


def build_digest():
    """Monta a mensagem de lembretes do dia (deve rodar dentro de app context)."""
    s = get_settings()
    adv = int(s.get("notify_advance_days") or 0)
    rows = db().execute("SELECT * FROM plants WHERE status NOT IN ('morta','doada') ORDER BY name COLLATE NOCASE").fetchall()
    fert, water, prune = [], [], []
    for r in rows:
        p = enrich(r)
        if s.get("notify_fert") == "1":
            for pl in p["plans"]:
                d = pl["due"]
                if d and d["days_left"] <= adv:
                    fert.append((p["name"], pl, d))
            if not p["plans"] and p["fert_due"] and p["fert_due"]["days_left"] <= adv:
                fert.append((p["name"], {"fertilizer": p.get("fertilizer_type") or "adubo", "dose": None}, p["fert_due"]))
        if s.get("notify_water") == "1" and not p["water_deferred"] and p["water_due"] and p["water_due"]["days_left"] <= adv:
            water.append((p["name"], p["water_due"]))
        if s.get("notify_prune") == "1" and p["prune_due"] and p["prune_due"]["days_left"] <= adv:
            prune.append((p["name"], p["prune_due"]))

    def when(d):
        n = d["days_left"]
        return f"atrasada {-n} dia(s)" if n < 0 else "hoje" if n == 0 else f"em {n} dia(s)"

    parts = []
    if fert:
        lines = [f"• {n}: {pl['fertilizer']}" + (f" ({pl['dose']})" if pl.get("dose") else "") + f" — {when(d)}" for n, pl, d in fert]
        parts.append("🌱 Adubação\n" + "\n".join(lines))
    if water:
        parts.append("💧 Rega\n" + "\n".join(f"• {n} — {when(d)}" for n, d in water))
    if prune:
        parts.append("✂️ Poda\n" + "\n".join(f"• {n} — {when(d)}" for n, d in prune))
    if not parts:
        return None
    msg = f"🌿 Caderno de Plantas — {date.today().strftime('%d/%m/%Y')}\n\n" + "\n\n".join(parts)
    if s.get("app_url"):
        msg += f"\n\nAbrir: {s['app_url']}"
    return msg


def scheduler_tick():
    with app.app_context():
        s = get_settings()
        if not (s.get("telegram_token") and s.get("telegram_chat_id")) and not s.get("discord_webhook"):
            return
        now = datetime.now()
        try:
            hh, mm = [int(x) for x in (s.get("notify_hour") or "08:00").split(":")[:2]]
        except ValueError:
            hh, mm = 8, 0
        today_s = now.date().isoformat()
        if s.get("last_sent") == today_s or (now.hour, now.minute) < (hh, mm):
            return
        msg = build_digest()
        pending = dict(s)
        for channel, credential in (("telegram", "telegram_token"), ("discord", "discord_webhook")):
            if s.get(channel + "_sent") == today_s:
                pending.pop(credential, None)
        results = notify.send_all(pending, msg) if msg else {}
        def save(key, value):
            db().execute("INSERT OR REPLACE INTO settings(key,value) VALUES(?,?)", (key, value))
        for channel, result in results.items():
            ok = result["ok"]
            status = "Enviado" if ok else "Falha, nova tentativa pendente"
            save(channel + "_result", f"{now:%d/%m/%Y %H:%M} · {status}")
            if ok:
                save(channel + "_sent", today_s)
        if all(result["ok"] for result in results.values()):
            save("last_sent", today_s)
        db().commit()


notify.start_scheduler(scheduler_tick)

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 8080)), debug=True)
