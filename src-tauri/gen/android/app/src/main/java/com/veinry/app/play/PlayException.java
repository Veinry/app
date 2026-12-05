package com.veinry.app.play;

public final class PlayException extends Exception {
    public enum Kind {
        UNAUTHORIZED,
        NOT_PURCHASED,
        NOT_AVAILABLE,
        RATE_LIMITED,
        SERVER,
        NETWORK,
        MALFORMED,
        UNKNOWN
    }

    public final Kind kind;
    public final int httpCode;

    public PlayException(Kind kind, String message) {
        this(kind, message, null, -1);
    }

    public PlayException(Kind kind, String message, Throwable cause) {
        this(kind, message, cause, -1);
    }

    public PlayException(Kind kind, String message, Throwable cause, int httpCode) {
        super(message, cause);
        this.kind = kind;
        this.httpCode = httpCode;
    }
}
