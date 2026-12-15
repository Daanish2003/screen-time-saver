package app.screentimesaver.rules

/** The optional "what will you do in this app?" note taken on the block screen. Stays on the device. */
object IntentNote {
    const val MAX_CHARS = 200

    /** Null when skipped or blank; otherwise one trimmed line of at most [MAX_CHARS]. */
    fun sanitize(raw: String?): String? =
        raw?.replace(Regex("\\s+"), " ")?.trim()?.take(MAX_CHARS)?.trim()?.ifEmpty { null }

    /** The prompt shown when the Pass ends. */
    fun promptText(note: String?): String = if (note == null) "Your Pass ended." else "You planned: $note"
}
