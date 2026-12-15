package app.screentimesaver.rules

/**
 * The one definition of every message that crosses the native <-> JS bridge, as versioned JSON lines
 * (`{"v":1,...}`, keys in a fixed order, one message per line). The TypeScript twin is
 * apps/native/lib/wire.ts; both sides parse the same golden strings in packages/wire-fixtures/wire.tsv.
 *
 * Writers emit only the current version. Parsers also accept the older space-delimited lines, so lines
 * queued before an upgrade are not lost. A line that is neither (or has a newer version) parses to null.
 */
object Wire {
    const val VERSION = 1

    /** One message kind: [parse] reads the current JSON or the old text line; [encode] writes JSON only. */
    interface Codec<T : Any> {
        fun parse(line: String): T?
        fun encode(value: T): String
    }

    private abstract class JsonCodec<T : Any> : Codec<T> {
        abstract fun fromJson(o: Map<String, Any?>): T?
        abstract fun fromLegacy(line: String): T?

        override fun parse(line: String): T? {
            val s = line.trim()
            if (!s.startsWith("{")) return fromLegacy(s)
            val o = MiniJson.parseObject(s) ?: return null
            if (o["v"] != VERSION.toLong()) return null
            return runCatching { fromJson(o) }.getOrNull()
        }
    }

    /** A Stay: one continuous span in the foreground in one app. */
    data class Stay(val pkg: String, val startMillis: Long, val endMillis: Long)

    /** The open Pause: when it began and when it lifts itself, if ever. */
    data class PauseState(val startMillis: Long, val untilMillis: Long?)

    /** The open Payment mode window. */
    data class PaymentState(val startMillis: Long, val untilMillis: Long)

    val event: Codec<BlockEvent> = object : JsonCodec<BlockEvent>() {
        override fun encode(value: BlockEvent) =
            MiniJson.line("at" to value.atMillis, "pkg" to value.pkg, "outcome" to value.outcome.name, "reason" to value.reason, "note" to value.note)

        override fun fromJson(o: Map<String, Any?>): BlockEvent? {
            val outcome = Outcome.entries.firstOrNull { it.name == o.str("outcome") } ?: return null
            return BlockEvent(o.str("pkg") ?: return null, o.long("at") ?: return null, outcome, o.str("reason"), o.str("note"))
        }

        override fun fromLegacy(line: String): BlockEvent? {
            val parts = line.split(' ', limit = 4)
            if (parts.size < 3) return null
            val at = parts[0].toLongOrNull() ?: return null
            val outcome = Outcome.entries.firstOrNull { it.name == parts[2] } ?: return null
            return BlockEvent(parts[1], at, outcome, parts.getOrNull(3))
        }
    }

    val stay: Codec<Stay> = object : JsonCodec<Stay>() {
        override fun encode(value: Stay) =
            MiniJson.line("start" to value.startMillis, "end" to value.endMillis, "pkg" to value.pkg)

        override fun fromJson(o: Map<String, Any?>): Stay? {
            val s = Stay(o.str("pkg") ?: return null, o.long("start") ?: return null, o.long("end") ?: return null)
            return s.takeIf { it.endMillis > it.startMillis }
        }

        override fun fromLegacy(line: String): Stay? {
            val p = line.split(' ')
            if (p.size != 3) return null
            val s = Stay(p[2], p[0].toLongOrNull() ?: return null, p[1].toLongOrNull() ?: return null)
            return s.takeIf { it.endMillis > it.startMillis }
        }
    }

    val session: Codec<FocusSession> = object : JsonCodec<FocusSession>() {
        override fun encode(value: FocusSession) =
            MiniJson.line("mode" to value.mode.name, "start" to value.startMillis, "planned" to value.plannedMillis)

        override fun fromJson(o: Map<String, Any?>): FocusSession? {
            return FocusSession(o.sessionMode() ?: return null, o.long("start") ?: return null, o.long("planned") ?: return null)
        }

        override fun fromLegacy(line: String): FocusSession? {
            val p = line.split(' ')
            if (p.size != 3) return null
            val mode = Mode.entries.firstOrNull { it.name == p[0] && it != Mode.NORMAL } ?: return null
            return FocusSession(mode, p[1].toLongOrNull() ?: return null, p[2].toLongOrNull() ?: return null)
        }
    }

    val sessionRecord: Codec<SessionRecord> = object : JsonCodec<SessionRecord>() {
        override fun encode(value: SessionRecord) = MiniJson.line(
            "mode" to value.mode.name, "start" to value.startMillis, "planned" to value.plannedMillis,
            "actual" to value.actualMillis, "outcome" to value.outcome.name,
        )

        override fun fromJson(o: Map<String, Any?>): SessionRecord? {
            val outcome = SessionOutcome.entries.firstOrNull { it.name == o.str("outcome") } ?: return null
            return SessionRecord(
                o.sessionMode() ?: return null, o.long("start") ?: return null, o.long("planned") ?: return null,
                o.long("actual") ?: return null, outcome,
            )
        }

        override fun fromLegacy(line: String): SessionRecord? {
            val p = line.split(' ')
            if (p.size != 5) return null
            val mode = Mode.entries.firstOrNull { it.name == p[0] && it != Mode.NORMAL } ?: return null
            val outcome = SessionOutcome.entries.firstOrNull { it.name == p[4] } ?: return null
            return SessionRecord(
                mode, p[1].toLongOrNull() ?: return null, p[2].toLongOrNull() ?: return null,
                p[3].toLongOrNull() ?: return null, outcome,
            )
        }
    }

    val nudge: Codec<NudgeRecord> = object : JsonCodec<NudgeRecord>() {
        override fun encode(value: NudgeRecord) = MiniJson.line(
            "at" to value.atMillis, "pkg" to value.pkg, "trigger" to value.trigger.name,
            "outcome" to value.outcome.name, "bonus" to value.bonus,
        )

        override fun fromJson(o: Map<String, Any?>): NudgeRecord? {
            return NudgeRecord(
            o.long("at") ?: return null,
            o.str("pkg") ?: return null,
            NudgeTrigger.entries.firstOrNull { it.name == o.str("trigger") } ?: return null,
            NudgeOutcome.entries.firstOrNull { it.name == o.str("outcome") } ?: return null,
            o["bonus"] as? Boolean ?: return null,
        )
        }

        override fun fromLegacy(line: String): NudgeRecord? {
            val p = line.split(' ')
            if (p.size != 5) return null
            return NudgeRecord(
                p[0].toLongOrNull() ?: return null,
                p[1],
                NudgeTrigger.entries.firstOrNull { it.name == p[2] } ?: return null,
                NudgeOutcome.entries.firstOrNull { it.name == p[3] } ?: return null,
                when (p[4]) { "1" -> true; "0" -> false; else -> return null },
            )
        }
    }

    /** The open Pause, as the service reports it to the app. */
    val pause: Codec<PauseState> = object : JsonCodec<PauseState>() {
        override fun encode(value: PauseState) = MiniJson.line("start" to value.startMillis, "until" to value.untilMillis)

        override fun fromJson(o: Map<String, Any?>): PauseState? {
            if (o["until"] != null && o.long("until") == null) return null
            return PauseState(o.long("start") ?: return null, o.long("until"))
        }

        override fun fromLegacy(line: String): PauseState? {
            val p = line.split(' ')
            val start = p.getOrNull(0)?.toLongOrNull() ?: return null
            val until = p.getOrNull(1)?.let { it.toLongOrNull() ?: return null }
            return PauseState(start, until)
        }
    }

    /** A finished Pause period. */
    val pauseRecord: Codec<PausePeriod> = object : JsonCodec<PausePeriod>() {
        override fun encode(value: PausePeriod) = MiniJson.line("start" to value.startMillis, "end" to value.endMillis)

        override fun fromJson(o: Map<String, Any?>): PausePeriod? {
            if (o["end"] != null && o.long("end") == null) return null
            return PausePeriod(o.long("start") ?: return null, o.long("end"))
        }

        override fun fromLegacy(line: String): PausePeriod? {
            val p = line.split(' ')
            val start = p.getOrNull(0)?.toLongOrNull() ?: return null
            val end = p.getOrNull(1)?.let { it.toLongOrNull() ?: return null }
            return PausePeriod(start, end)
        }
    }

    /** The open Payment mode window: when it began and when it ends itself. */
    val payment: Codec<PaymentState> = object : JsonCodec<PaymentState>() {
        override fun encode(value: PaymentState) = MiniJson.line("start" to value.startMillis, "until" to value.untilMillis)

        override fun fromJson(o: Map<String, Any?>): PaymentState? {
            return PaymentState(o.long("start") ?: return null, o.long("until") ?: return null)
        }

        override fun fromLegacy(line: String): PaymentState? {
            val p = line.split(' ')
            if (p.size != 2) return null
            return PaymentState(p[0].toLongOrNull() ?: return null, p[1].toLongOrNull() ?: return null)
        }
    }

    val schedule: Codec<Schedule> = object : JsonCodec<Schedule>() {
        override fun encode(value: Schedule) = MiniJson.line(
            "id" to value.id, "enabled" to value.enabled, "mode" to value.mode.name,
            "days" to value.days.sorted(), "start" to value.startMinute, "end" to value.endMinute,
            "pkgs" to value.packages.sorted(),
        )

        override fun fromJson(o: Map<String, Any?>): Schedule? {
            return build(
            o.str("id") ?: return null, o["enabled"] as? Boolean ?: return null, o.sessionMode(),
            o.longList("days")?.map { it.toInt() }?.toSet() ?: return null,
            o.long("start")?.toInt() ?: return null, o.long("end")?.toInt() ?: return null,
            o.strList("pkgs")?.toSet() ?: return null,
        )
        }

        override fun fromLegacy(line: String): Schedule? {
            val p = line.split(' ')
            if (p.size != 7) return null
            val mode = Mode.entries.firstOrNull { it.name == p[2] && it != Mode.NORMAL }
            val days = p[3].mapNotNull { it.digitToIntOrNull() }.toSet()
            return build(
                p[0], p[1] == "1", mode, days, p[4].toIntOrNull() ?: return null, p[5].toIntOrNull() ?: return null,
                p[6].split(',').filter { it.isNotBlank() }.toSet(),
            )
        }

        private fun build(
            id: String, enabled: Boolean, mode: Mode?, days: Set<Int>, start: Int, end: Int, pkgs: Set<String>,
        ): Schedule? {
            val validDays = days.filter { it in 1..7 }.toSet()
            if (mode == null || validDays.isEmpty() || pkgs.isEmpty()) return null
            if (start !in 0..1439 || end !in 0..1439 || end == start) return null
            return Schedule(id, enabled, mode, validDays, start, end, pkgs)
        }
    }

    val limit: Codec<Limit> = object : JsonCodec<Limit>() {
        override fun encode(value: Limit) = MiniJson.line(
            "kind" to value.kind.name, "value" to value.value, "perOpen" to value.minutesPerOpen,
            "pkgs" to value.packages.sorted(),
        )

        override fun fromJson(o: Map<String, Any?>): Limit? {
            return build(
            LimitKind.entries.firstOrNull { it.name == o.str("kind") } ?: return null,
            o.long("value")?.toInt() ?: return null, o.long("perOpen")?.toInt(),
            o.strList("pkgs")?.toSet() ?: return null,
        )
        }

        override fun fromLegacy(line: String): Limit? {
            val p = line.split(' ')
            if (p.size != 4) return null
            return build(
                LimitKind.entries.firstOrNull { it.name == p[0] } ?: return null,
                p[1].toIntOrNull() ?: return null, p[2].toIntOrNull(),
                p[3].split(',').filter { it.isNotBlank() }.toSet(),
            )
        }

        private fun build(kind: LimitKind, value: Int, perOpen: Int?, pkgs: Set<String>): Limit? {
            if (value <= 0 || pkgs.isEmpty()) return null
            return Limit(kind, value, if (kind == LimitKind.OPENS) perOpen?.takeIf { it > 0 } else null, pkgs)
        }
    }

    /** A Habit gate mirrored to the service (Block packages resolved). There is no old text format. */
    val habitGate: Codec<HabitGate> = object : JsonCodec<HabitGate>() {
        override fun encode(value: HabitGate) = MiniJson.line(
            "habit" to value.habitId, "until" to value.clearedUntilMillis, "pkgs" to value.packages.sorted(),
        )

        override fun fromJson(o: Map<String, Any?>): HabitGate? {
            val habit = o.str("habit")?.takeIf { it.isNotBlank() } ?: return null
            val until = if (o["until"] == null) null else o.long("until") ?: return null
            val pkgs = o.strList("pkgs")?.toSet()?.takeIf { it.isNotEmpty() } ?: return null
            return HabitGate(habit, pkgs, until)
        }

        override fun fromLegacy(line: String): HabitGate? = null
    }

    /** The home screen widget summary. There is no old text format. */
    val widget: Codec<WidgetSummary> = object : JsonCodec<WidgetSummary>() {
        override fun encode(value: WidgetSummary) = MiniJson.line(
            "streak" to value.streak, "level" to value.level, "today" to value.todayMs, "at" to value.atMillis,
        )

        override fun fromJson(o: Map<String, Any?>): WidgetSummary? {
            val streak = o.long("streak") ?: return null
            val level = o.long("level") ?: return null
            val today = o.long("today") ?: return null
            if (streak < 0 || level < 1 || today < 0) return null
            return WidgetSummary(streak.toInt(), level.toInt(), today, o.long("at") ?: return null)
        }

        override fun fromLegacy(line: String): WidgetSummary? = null
    }

    /** Every kind by the name used in the golden fixtures. */
    val codecs: Map<String, Codec<*>> = mapOf(
        "event" to event, "stay" to stay, "session" to session, "sessionRecord" to sessionRecord,
        "nudge" to nudge, "pause" to pause, "pauseRecord" to pauseRecord, "payment" to payment, "schedule" to schedule, "limit" to limit, "widget" to widget, "habitGate" to habitGate,
    )

    /** Parses [line] as [kind] (current or old format) and writes it back in the current format. */
    fun normalize(kind: String, line: String): String? {
        @Suppress("UNCHECKED_CAST")
        val codec = codecs[kind] as? Codec<Any> ?: return null
        return codec.parse(line)?.let { codec.encode(it) }
    }

    private fun Map<String, Any?>.str(k: String) = this[k] as? String
    private fun Map<String, Any?>.long(k: String) = this[k] as? Long
    private fun Map<String, Any?>.strList(k: String): List<String>? =
        (this[k] as? List<*>)?.map { it as? String ?: return null }

    private fun Map<String, Any?>.longList(k: String): List<Long>? =
        (this[k] as? List<*>)?.map { it as? Long ?: return null }

    private fun Map<String, Any?>.sessionMode(): Mode? =
        Mode.entries.firstOrNull { it.name == str("mode") && it != Mode.NORMAL }
}

/** Just enough JSON for flat wire messages: strings, integers, booleans, null and arrays of those. */
internal object MiniJson {
    /** `{"v":1,<pairs>}`; null values are left out. */
    fun line(vararg pairs: Pair<String, Any?>): String {
        val sb = StringBuilder("""{"v":${Wire.VERSION}""")
        for ((k, v) in pairs) if (v != null) sb.append(',').append(quote(k)).append(':').append(value(v))
        return sb.append('}').toString()
    }

    private fun value(v: Any): String = when (v) {
        is String -> quote(v)
        is Boolean, is Number -> v.toString()
        is Collection<*> -> v.joinToString(",", "[", "]") { value(it!!) }
        else -> throw IllegalArgumentException("unsupported ${v::class}")
    }

    fun quote(s: String): String {
        val sb = StringBuilder("\"")
        for (c in s) when {
            c == '"' -> sb.append("\\\"")
            c == '\\' -> sb.append("\\\\")
            c == '\n' -> sb.append("\\n")
            c == '\r' -> sb.append("\\r")
            c == '\t' -> sb.append("\\t")
            c == '\b' -> sb.append("\\b")
            c == '\u000c' -> sb.append("\\f")
            c < ' ' -> sb.append("\\u%04x".format(c.code))
            else -> sb.append(c)
        }
        return sb.append('"').toString()
    }

    /** The object at the top of [text], or null when it is not valid JSON of that shape. */
    fun parseObject(text: String): Map<String, Any?>? {
        val p = Parser(text)
        return runCatching { p.obj().also { p.end() } }.getOrNull()
    }

    private class Parser(val s: String) {
        var i = 0

        fun fail(): Nothing = throw IllegalArgumentException("bad json at $i")
        fun ws() { while (i < s.length && s[i].isWhitespace()) i++ }
        fun end() { ws(); if (i != s.length) fail() }
        fun expect(c: Char) { ws(); if (i >= s.length || s[i] != c) fail(); i++ }

        fun obj(): Map<String, Any?> {
            expect('{')
            val m = LinkedHashMap<String, Any?>()
            ws()
            if (s.getOrNull(i) == '}') { i++; return m }
            while (true) {
                ws()
                val k = str()
                expect(':')
                m[k] = value()
                ws()
                when (s.getOrNull(i++)) { ',' -> continue; '}' -> return m; else -> fail() }
            }
        }

        fun value(): Any? {
            ws()
            return when (val c = s.getOrNull(i) ?: fail()) {
                '"' -> str()
                '[' -> list()
                't' -> lit("true", true)
                'f' -> lit("false", false)
                'n' -> lit("null", null)
                else -> if (c == '-' || c.isDigit()) num() else fail()
            }
        }

        fun lit(word: String, v: Any?): Any? {
            if (!s.startsWith(word, i)) fail()
            i += word.length
            return v
        }

        fun num(): Long {
            val st = i
            if (s[i] == '-') i++
            while (i < s.length && s[i].isDigit()) i++
            if (i == st || (i < s.length && s[i] in ".eE")) fail()
            return s.substring(st, i).toLong()
        }

        fun list(): List<Any?> {
            expect('[')
            val out = mutableListOf<Any?>()
            ws()
            if (s.getOrNull(i) == ']') { i++; return out }
            while (true) {
                out.add(value())
                ws()
                when (s.getOrNull(i++)) { ',' -> continue; ']' -> return out; else -> fail() }
            }
        }

        fun str(): String {
            if (s.getOrNull(i) != '"') fail()
            i++
            val sb = StringBuilder()
            while (true) {
                val c = s.getOrNull(i++) ?: fail()
                when (c) {
                    '"' -> return sb.toString()
                    '\\' -> when (val e = s.getOrNull(i++) ?: fail()) {
                        'n' -> sb.append('\n'); 'r' -> sb.append('\r'); 't' -> sb.append('\t')
                        'b' -> sb.append('\b'); 'f' -> sb.append('\u000c')
                        '"', '\\', '/' -> sb.append(e)
                        'u' -> { sb.append(s.substring(i, i + 4).toInt(16).toChar()); i += 4 }
                        else -> fail()
                    }
                    else -> sb.append(c)
                }
            }
        }
    }
}
