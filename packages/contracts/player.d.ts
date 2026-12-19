export interface paths {
    "/v1/uploads": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** @description PUT the exact location-free image/jpeg to the private URL within 5 minutes. */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": components["schemas"]["Upload"];
                };
            };
            responses: {
                /** @description Temporary PUT only */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** Format: uri */
                            putUrl: string;
                        };
                    };
                };
                /** @description Invalid JSON or fields */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                        };
                    };
                };
                /** @description Missing or invalid guest session */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unauthorized";
                        };
                    };
                };
                /** @description Guest has no invitation or guest intake is closed */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "ineligible";
                        };
                    };
                };
                /** @description Submission already used for another photo */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "conflict";
                        };
                    };
                };
                /** @description Try again with the same submission */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/observations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Own private journal, newest first */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            observations: components["schemas"]["Observation"][];
                        };
                    };
                };
                /** @description Invalid JSON or fields */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                        };
                    };
                };
                /** @description Missing or invalid guest session */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unauthorized";
                        };
                    };
                };
                /** @description Try again with the same submission */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                        };
                    };
                };
            };
        };
        put?: never;
        /** @description Replay the same upload reference for the original receipt. Never change submissionId on retry. */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": components["schemas"]["Upload"];
                };
            };
            responses: {
                /** @description Saved and queued */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Observation"];
                    };
                };
                /** @description Invalid JSON or fields */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                        };
                    };
                };
                /** @description Missing or invalid guest session */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unauthorized";
                        };
                    };
                };
                /** @description Guest has no invitation or guest intake is closed */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "ineligible";
                        };
                    };
                };
                /** @description Submission already used for another photo */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "conflict";
                        };
                    };
                };
                /** @description Missing, incomplete or invalid JPEG */
                422: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_upload";
                        };
                    };
                };
                /** @description Try again with the same submission */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/discoveries": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** @description Private journal with current progress. Group completed cards by species id for the field guide. */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Newest first */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            observations: components["schemas"]["Discovery"][];
                        };
                    };
                };
                /** @description Invalid JSON or fields */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                        };
                    };
                };
                /** @description Missing or invalid guest session */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unauthorized";
                        };
                    };
                };
                /** @description Try again with the same submission */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/discoveries/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** @description Poll only the current observation. Stop on ready, review (unknown result) or stopped. */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Current discovery */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Discovery"];
                    };
                };
                /** @description Invalid JSON or fields */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                        };
                    };
                };
                /** @description Missing or invalid guest session */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unauthorized";
                        };
                    };
                };
                /** @description Not found or not yours */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "not_found";
                        };
                    };
                };
                /** @description Try again with the same submission */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/cards/{id}/illustration": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Private card artwork */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "image/png": string;
                    };
                };
                /** @description Invalid JSON or fields */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                        };
                    };
                };
                /** @description Missing or invalid guest session */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unauthorized";
                        };
                    };
                };
                /** @description Not found or not yours */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "not_found";
                        };
                    };
                };
                /** @description Try again with the same submission */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/player/auth/challenges": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        email: string;
                        /** @enum {string} */
                        language: "zh" | "en";
                        /** @enum {boolean} */
                        agreed: true;
                    };
                };
            };
            responses: {
                /** @description Player sign-in code sent */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** Format: uuid */
                            challengeId: string;
                            resendAfter: number;
                            expiresIn: number;
                        };
                    };
                };
                /** @description Invalid request or missing declaration */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                            retryable: boolean;
                            /** Format: uuid */
                            challengeId?: string;
                        };
                    };
                };
                /** @description Wrong origin */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "forbidden";
                            retryable: boolean;
                            /** Format: uuid */
                            challengeId?: string;
                        };
                    };
                };
                /** @description Wait before requesting another code */
                429: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "rate_limited";
                            retryable: boolean;
                            /** Format: uuid */
                            challengeId?: string;
                        };
                    };
                };
                /** @description Service unavailable */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                            retryable: boolean;
                            /** Format: uuid */
                            challengeId?: string;
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/player/auth/sessions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        email: string;
                        /** Format: uuid */
                        challengeId: string;
                        /** @enum {boolean} */
                        agreed: true;
                        code: string;
                        timeZone?: string;
                    };
                };
            };
            responses: {
                /** @description Signed in with a private player session */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["PlayerSession"];
                    };
                };
                /** @description Invalid request or missing declaration */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                            retryable: boolean;
                            /** Format: uuid */
                            challengeId?: string;
                        };
                    };
                };
                /** @description Access denied */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "forbidden" | "not_admitted" | "registration_closed" | "disabled";
                            retryable: boolean;
                            /** Format: uuid */
                            challengeId?: string;
                        };
                    };
                };
                /** @description Correct the code or request a new one */
                422: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "wrong_code" | "expired_code";
                            retryable: boolean;
                            /** Format: uuid */
                            challengeId?: string;
                        };
                    };
                };
                /** @description Service unavailable */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                            retryable: boolean;
                            /** Format: uuid */
                            challengeId?: string;
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/player/session": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: {
            parameters: {
                query?: never;
                header?: {
                    "x-player-entry"?: "foreground";
                };
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Current player */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["PlayerSession"];
                    };
                };
                /** @description Invalid request or missing declaration */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                            retryable: boolean;
                            /** Format: uuid */
                            challengeId?: string;
                        };
                    };
                };
                /** @description Sign in again */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unauthorized";
                            retryable: boolean;
                            /** Format: uuid */
                            challengeId?: string;
                        };
                    };
                };
                /** @description Wrong origin */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "forbidden";
                            retryable: boolean;
                            /** Format: uuid */
                            challengeId?: string;
                        };
                    };
                };
                /** @description Service unavailable */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                            retryable: boolean;
                            /** Format: uuid */
                            challengeId?: string;
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete: {
            parameters: {
                query?: never;
                header?: {
                    "x-player-session"?: string;
                };
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Signed out on this device */
                204: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Invalid request or missing declaration */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                            retryable: boolean;
                            /** Format: uuid */
                            challengeId?: string;
                        };
                    };
                };
                /** @description Wrong origin or session changed */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "forbidden";
                            retryable: boolean;
                            /** Format: uuid */
                            challengeId?: string;
                        };
                    };
                };
                /** @description Service unavailable */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                            retryable: boolean;
                            /** Format: uuid */
                            challengeId?: string;
                        };
                    };
                };
            };
        };
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/player/account/deletion-challenges": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: {
            parameters: {
                query?: never;
                header: {
                    "x-player-id": string;
                };
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        /** @enum {string} */
                        language: "en" | "zh";
                    };
                };
            };
            responses: {
                /** @description Code sent to the current player */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** Format: uuid */
                            challengeId: string;
                            resendAfter: number;
                        };
                    };
                };
                /** @description Invalid request or missing declaration */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                            retryable: boolean;
                            /** Format: uuid */
                            challengeId?: string;
                        };
                    };
                };
                /** @description Sign in again */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unauthorized";
                            retryable: boolean;
                            /** Format: uuid */
                            challengeId?: string;
                        };
                    };
                };
                /** @description Wrong origin or player */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "forbidden";
                            retryable: boolean;
                            /** Format: uuid */
                            challengeId?: string;
                        };
                    };
                };
                /** @description Wait before requesting another code */
                429: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "rate_limited";
                            retryable: boolean;
                            /** Format: uuid */
                            challengeId?: string;
                        };
                    };
                };
                /** @description Service unavailable */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                            retryable: boolean;
                            /** Format: uuid */
                            challengeId?: string;
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/player/account/deletion-verifications": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: {
            parameters: {
                query?: never;
                header: {
                    "x-player-id": string;
                };
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        /** Format: uuid */
                        challengeId: string;
                        code: string;
                    };
                };
            };
            responses: {
                /** @description Review the impact before deciding in this session */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            confirmation: string;
                            /** @enum {string} */
                            revoke: "all_player_sessions";
                            /** @enum {string} */
                            remove: "account_and_private_assets";
                            /** @enum {number} */
                            cleanupHours: 24;
                            /** @enum {number} */
                            backupDays: 7;
                        };
                    };
                };
                /** @description Invalid request or missing declaration */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                            retryable: boolean;
                            /** Format: uuid */
                            challengeId?: string;
                        };
                    };
                };
                /** @description Sign in again */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unauthorized";
                            retryable: boolean;
                            /** Format: uuid */
                            challengeId?: string;
                        };
                    };
                };
                /** @description Wrong origin or player */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "forbidden";
                            retryable: boolean;
                            /** Format: uuid */
                            challengeId?: string;
                        };
                    };
                };
                /** @description Correct the code or request another one */
                422: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "wrong_code" | "expired_code";
                            retryable: boolean;
                            /** Format: uuid */
                            challengeId?: string;
                        };
                    };
                };
                /** @description Service unavailable */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                            retryable: boolean;
                            /** Format: uuid */
                            challengeId?: string;
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/player/account/deletions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: {
            parameters: {
                query?: never;
                header: {
                    "x-player-id": string;
                };
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        confirmation: string;
                        /** @enum {string} */
                        decision: "keep" | "delete";
                    };
                };
            };
            responses: {
                /** @description Decision applied and confirmation consumed */
                204: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Invalid request or missing declaration */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                            retryable: boolean;
                            /** Format: uuid */
                            challengeId?: string;
                        };
                    };
                };
                /** @description Sign in again */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unauthorized";
                            retryable: boolean;
                            /** Format: uuid */
                            challengeId?: string;
                        };
                    };
                };
                /** @description Wrong origin or player */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "forbidden";
                            retryable: boolean;
                            /** Format: uuid */
                            challengeId?: string;
                        };
                    };
                };
                /** @description Verify again before deciding */
                422: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "expired_code";
                            retryable: boolean;
                            /** Format: uuid */
                            challengeId?: string;
                        };
                    };
                };
                /** @description Service unavailable */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                            retryable: boolean;
                            /** Format: uuid */
                            challengeId?: string;
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/player/scanner": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: {
            parameters: {
                query: {
                    instanceId: string;
                };
                header: {
                    "x-player-id": string;
                };
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Current balance and the active scan in this browser */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ScannerState"];
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Missing or expired player session */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unauthorized";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Wrong origin or player changed */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "forbidden";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Check the original submission before retrying */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/player/scan-balance": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: {
            parameters: {
                query?: never;
                header: {
                    "x-player-id": string;
                };
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Current game-day balance without renewing the session */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ScanBalance"];
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Missing or expired player session */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unauthorized";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Wrong origin or player changed */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "forbidden";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Check the original submission before retrying */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/player/uploads": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: {
            parameters: {
                query?: never;
                header: {
                    "x-player-id": string;
                };
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": components["schemas"]["Upload"];
                };
            };
            responses: {
                /** @description PUT the exact location-free JPEG within five minutes. No scan charged. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** Format: uri */
                            putUrl: string;
                        };
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Missing or expired player session */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unauthorized";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Wrong origin or player changed */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "forbidden";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Already accepted. Read the original submission instead. */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "conflict";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Check the original submission before retrying */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/player/observations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: {
            parameters: {
                query?: never;
                header: {
                    "x-player-id": string;
                };
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        /** Format: uuid */
                        submissionId: string;
                        sha256: string;
                        bytes: number;
                        /** Format: uuid */
                        instanceId: string;
                        discovery?: components["schemas"]["DiscoveryPoint"];
                    };
                };
            };
            responses: {
                /** @description Accepted once or replayed with original balance */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ScanReceipt"];
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Missing or expired player session */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unauthorized";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Wrong origin or player changed */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "forbidden";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Changed content, busy browser or intake refused */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "conflict" | "occupied" | "exhausted" | "paused" | "budget";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Missing, corrupt or unsafe JPEG */
                422: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_upload";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Check the original submission before retrying */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/player/submissions/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: {
            parameters: {
                query?: never;
                header: {
                    "x-player-id": string;
                };
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Original receipt including balance at acceptance */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ScanReceipt"];
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Missing or expired player session */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unauthorized";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Wrong origin or player changed */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "forbidden";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description No receipt for this player */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "not_found";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Check the original submission before retrying */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/player/observations/{id}/photo": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: {
            parameters: {
                query: {
                    instanceId: string;
                    /** @description Check access to an already visible original without fetching bytes or renewing the session */
                    verify?: "1";
                };
                header: {
                    "x-player-id": string;
                };
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Private active scan for this browser */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "image/jpeg": string;
                    };
                };
                /** @description Still authorized to display this photo */
                204: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Missing or expired player session */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unauthorized";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Wrong origin or player changed */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "forbidden";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description No active scan here */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "not_found";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Check the original submission before retrying */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/player/observations/{id}/illustration": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: {
            parameters: {
                query: {
                    instanceId: string;
                };
                header: {
                    "x-player-id": string;
                };
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Private illustration for the pending card in this browser */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "image/png": string;
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Missing or expired player session */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unauthorized";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Wrong origin or player changed */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "forbidden";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description No pending card here */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "not_found";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Check the original submission before retrying */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/player/observations/{id}/card": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: {
            parameters: {
                query: {
                    instanceId: string;
                };
                header: {
                    "x-player-id": string;
                };
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Pending individual card in this browser */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["PendingCard"];
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Missing or expired player session */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unauthorized";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Wrong origin or player changed */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "forbidden";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description No pending card here */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "not_found";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Check the original submission before retrying */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/player/observations/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: {
            parameters: {
                query: {
                    instanceId: string;
                };
                header: {
                    "x-player-id": string;
                };
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Scan stage, with identification details only for an active confirmed species */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ScanProgress"];
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Missing or expired player session */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unauthorized";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Wrong origin or player changed */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "forbidden";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description No active scan here */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "not_found";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Check the original submission before retrying */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/player/observations/{id}/result": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: {
            parameters: {
                query: {
                    instanceId: string;
                };
                header: {
                    "x-player-id": string;
                };
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Final no-card result and personal settlement for this browser */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ScanOutcome"];
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Missing or expired player session */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unauthorized";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Wrong origin or player changed */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "forbidden";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description No result here */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "not_found";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Check the original submission before retrying */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/player/cards/{id}/save": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: {
            parameters: {
                query?: never;
                header: {
                    "x-player-id": string;
                };
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        /** Format: uuid */
                        instanceId: string;
                        /** Format: uuid */
                        requestId: string;
                    };
                };
            };
            responses: {
                /** @description Current collection state and original settlement, if any */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["CardDecision"];
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Missing or expired player session */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unauthorized";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Wrong origin or player changed */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "forbidden";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Card unavailable in this browser */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "not_found";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Request ID already used for another card or action */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "conflict";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Check the original submission before retrying */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/player/cards/{id}/discard": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: {
            parameters: {
                query?: never;
                header: {
                    "x-player-id": string;
                };
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        /** Format: uuid */
                        instanceId: string;
                        /** Format: uuid */
                        requestId: string;
                        /** @enum {boolean} */
                        confirmed: true;
                    };
                };
            };
            responses: {
                /** @description Current collection state and original settlement, if any */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["CardDecision"];
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Missing or expired player session */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unauthorized";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Wrong origin or player changed */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "forbidden";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Card unavailable in this browser */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "not_found";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Request ID already used for another card or action */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "conflict";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Check the original submission before retrying */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/player/cards/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: {
            parameters: {
                query: {
                    instanceId: string;
                    requestId: string;
                };
                header: {
                    "x-player-id": string;
                };
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Current collection state and original settlement, if any */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["CardDecision"];
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Missing or expired player session */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unauthorized";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Wrong origin or player changed */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "forbidden";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Card unavailable in this browser */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "not_found";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Request ID already used for another card or action */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "conflict";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Check the original submission before retrying */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete: {
            parameters: {
                query: {
                    confirm: "delete";
                    requestId: string;
                    copies: number;
                };
                header: {
                    "x-player-id": string;
                };
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Card removed. Current cover of this species or null if unlit */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["CardDeletion"];
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Missing or expired player session */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unauthorized";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Wrong origin or player changed */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "forbidden";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description No owned collection for this card */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "not_found";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Collection changed or request ID reused. Reopen the card */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "conflict";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Check the original submission before retrying */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
            };
        };
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/player/cards/{id}/illustration": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: {
            parameters: {
                query?: never;
                header: {
                    "x-player-id": string;
                };
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Saved illustration belonging to this player */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "image/png": string;
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Missing or expired player session */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unauthorized";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Wrong origin or player changed */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "forbidden";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description No collected card */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "not_found";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Check the original submission before retrying */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/player/dex": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: {
            parameters: {
                query?: {
                    after?: string;
                    section?: "open" | "paused";
                    q?: string;
                    collection?: "all" | "collected" | "undiscovered";
                    rarity?: "common" | "uncommon" | "rare" | "epic" | "legendary";
                    category?: "mammals" | "birds" | "reptiles" | "amphibians" | "fish" | "insects" | "arachnids" | "crustaceans" | "mollusks" | "others";
                    sort?: "recent" | "rarity" | "ovr";
                };
                header: {
                    "x-player-id": string;
                };
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Latest owned covers and anonymous open slots. Viewing the grid does not mark cards read. */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["DexPage"];
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Missing or expired player session */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unauthorized";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Wrong origin or player changed */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "forbidden";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Check the original submission before retrying */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/player/dex/{speciesId}/cards": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: {
            parameters: {
                query?: {
                    cardId?: string;
                };
                header: {
                    "x-player-id": string;
                };
                path: {
                    /** @description Opaque grid key */
                    speciesId: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Latest or selected individual and its adjacent card IDs, newest first */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["DexCard"];
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Missing or expired player session */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unauthorized";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Wrong origin or player changed */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "forbidden";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description No such owned card in this slot */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "not_found";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Check the original submission before retrying */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/player/cards/{id}/read": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: {
            parameters: {
                query?: never;
                header: {
                    "x-player-id": string;
                };
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Idempotently acknowledge one card and return whether any remain unread */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ReadMarker"];
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Missing or expired player session */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unauthorized";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Wrong origin or player changed */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "forbidden";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description No owned card */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "not_found";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Check the original submission before retrying */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/player/cards/{id}/original": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: {
            parameters: {
                query?: {
                    /** @description Check access to an already visible original without fetching bytes or renewing the session */
                    verify?: "1";
                };
                header: {
                    "x-player-id": string;
                };
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Original photo belonging to the player */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "image/jpeg": string;
                    };
                };
                /** @description Still authorized to display this photo */
                204: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Missing or expired player session */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unauthorized";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Wrong origin or player changed */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "forbidden";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description No collected card */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "not_found";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Check the original submission before retrying */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/player/growth": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: {
            parameters: {
                query?: never;
                header: {
                    "x-player-id": string;
                };
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Current XP, level, holdings and seven account days */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["GrowthSummary"];
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Missing or expired player session */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unauthorized";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Wrong origin or player changed */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "forbidden";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Check the original submission before retrying */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/player/profile": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: {
            parameters: {
                query?: {
                    section?: "rare" | "cards";
                    after?: string;
                };
                header: {
                    "x-player-id": string;
                };
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Current profile and optional page of owned cards, newest first */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["PlayerProfile"];
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Missing or expired player session */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unauthorized";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Wrong origin or player changed */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "forbidden";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Check the original submission before retrying */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch: {
            parameters: {
                query?: never;
                header: {
                    "x-player-id": string;
                };
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        nickname: string;
                    } | {
                        avatar: {
                            /** @enum {string} */
                            official: "fox" | "rabbit" | "cat";
                        } | {
                            /** Format: uuid */
                            cardId: string;
                        };
                    };
                };
            };
            responses: {
                /** @description Current nickname and avatar after one change */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["PlayerProfile"];
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Missing or expired player session */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unauthorized";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Wrong origin or player changed */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "forbidden";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description No such owned illustration */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "not_found";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Check the original submission before retrying */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
            };
        };
        trace?: never;
    };
    "/v1/player/feedback-attachments": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: {
            parameters: {
                query?: never;
                header: {
                    "x-player-id": string;
                };
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        jpeg: string;
                    };
                };
            };
            responses: {
                /** @description Private image for one submission */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** Format: uuid */
                            id: string;
                        };
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Missing or expired player session */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unauthorized";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Wrong origin or player changed */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "forbidden";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Check the original submission before retrying */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/player/cards/{id}/feedback-source": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: {
            parameters: {
                query?: never;
                header: {
                    "x-player-id": string;
                };
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Dex slot for reopening a collected card after a gallery switch */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** Format: uuid */
                            slot: string;
                        };
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Missing or expired player session */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unauthorized";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Wrong origin or player changed */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "forbidden";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description No such collected card */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "not_found";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Check the original submission before retrying */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/player/feedback": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: {
            parameters: {
                query?: never;
                header: {
                    "x-player-id": string;
                };
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        /** Format: uuid */
                        requestId: string;
                        message: string;
                        /** Format: uuid */
                        cardId?: string;
                        attachments: string[];
                    };
                };
            };
            responses: {
                /** @description Feedback submitted */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {boolean} */
                            sent: true;
                        };
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Missing or expired player session */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unauthorized";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Wrong origin or player changed */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "forbidden";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description No such collected card */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "not_found";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Request already used for different feedback */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "conflict";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Check the original submission before retrying */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/player/profile/avatar/{version}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: {
            parameters: {
                query?: never;
                header: {
                    "x-player-id": string;
                };
                path: {
                    version: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Current private avatar copy only */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "image/png": string;
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "invalid_request";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Missing or expired player session */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unauthorized";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Wrong origin or player changed */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "forbidden";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description This avatar is unavailable */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "not_found";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
                /** @description Check the original submission before retrying */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            /** @enum {string} */
                            code: "unavailable";
                            retryable: boolean;
                            /** Format: uuid */
                            submissionId?: string;
                        };
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        Upload: {
            /** Format: uuid */
            submissionId: string;
            sha256: string;
            bytes: number;
        };
        Observation: {
            /** Format: uuid */
            id: string;
            /** Format: date-time */
            receivedAt: string;
            /** @enum {string} */
            status: "queued";
        };
        Discovery: {
            /** Format: uuid */
            id: string;
            /** Format: date-time */
            receivedAt: string;
            /** @enum {string} */
            stage: "queued" | "recognizing" | "drawing" | "ready" | "review" | "stopped";
            species: {
                id: string;
                scientificName: string;
                zh: string;
                en: string;
                traitZh: string;
                traitEn: string;
            } | null;
            card: {
                /** Format: uuid */
                id: string;
                /** Format: date-time */
                issuedAt: string;
            } | null;
        };
        PlayerSession: {
            player: components["schemas"]["Player"];
            /** @description Non-authorizing tag for detecting a changed cookie */
            sessionTag?: string;
            /** Format: date-time */
            expiresAt: string;
            /** Format: date-time */
            absoluteExpiresAt: string;
        };
        Player: {
            /** Format: uuid */
            id: string;
            nickname: string;
            /** @enum {string} */
            avatar: "fox";
            timeZone: string;
            /** Format: email */
            email: string;
        };
        ScannerState: {
            allowance: number;
            dailyRemaining: number;
            extraRemaining: number;
            used: number;
            /** Format: date-time */
            serverTime: string;
            /** Format: date-time */
            resetAt: string;
            remaining: number;
            /** @enum {string|null} */
            restriction: "exhausted" | "paused" | "budget" | null;
            active: {
                /** Format: uuid */
                id: string;
                /** Format: uuid */
                submissionId: string;
                /** Format: date-time */
                receivedAt: string;
                /** @enum {string} */
                status: "queued";
                remaining: number;
                /** @enum {number} */
                charged: 1;
            } | null;
            /** Format: uuid */
            resultId?: string | null;
            unread?: boolean;
            returning?: boolean;
            /** Format: date-time */
            nextDeadline?: string | null;
            collectedToday?: number;
        };
        ScanBalance: {
            allowance: number;
            remaining: number;
            dailyRemaining: number;
            extraRemaining: number;
            used: number;
            /** @enum {string|null} */
            restriction: "exhausted" | "paused" | "budget" | null;
            /** Format: date-time */
            serverTime: string;
            /** Format: date-time */
            resetAt: string;
        };
        ScanReceipt: {
            /** Format: uuid */
            id: string;
            /** Format: uuid */
            submissionId: string;
            /** Format: date-time */
            receivedAt: string;
            /** @enum {string} */
            status: "queued";
            remaining: number;
            /** @enum {number} */
            charged: 1;
        };
        /** @description This capture only. Save privately for the owner. No identification consent. */
        DiscoveryPoint: {
            latitude: number;
            longitude: number;
        };
        PendingCard: {
            /** Format: uuid */
            id: string;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            expiresAt: string;
            /** Format: date-time */
            serverTime: string;
            /** Format: date */
            foundOn: string;
            range?: components["schemas"]["SpeciesRange"];
            discovery?: {
                latitude: number;
                longitude: number;
            } | null;
            nickname: string;
            /** @enum {string} */
            rarity: "common" | "uncommon" | "rare" | "epic" | "legendary";
            introduction: {
                zh: string;
                en: string;
            };
            fact: {
                zh: string;
                en: string;
            };
            stats: number[];
        };
        SpeciesRange: {
            /** @enum {string} */
            type: "Feature";
            properties: {
                source: {
                    zh: string;
                    en: string;
                };
                precision: {
                    zh: string;
                    en: string;
                };
            };
            geometry: {
                /** @enum {string} */
                type: "MultiPolygon";
                coordinates: number[][][][];
            };
        };
        ScanProgress: {
            /** Format: uuid */
            id: string;
            /** @enum {string} */
            stage: "queued" | "identifying" | "identified" | "unconfirmed" | "outside" | "paused" | "failed" | "unknown";
            identification: components["schemas"]["Identification"];
            /** @enum {string} */
            drawing?: "drawing" | "unknown" | "ready";
            /** Format: uuid */
            cardId?: string;
        };
        Identification: {
            scientificName: string;
            commonName: {
                zh: string;
                en: string;
            };
            traits: {
                zh: string;
                en: string;
            }[];
            guide: {
                zh: string;
                en: string;
            };
        } | null;
        ScanOutcome: {
            /** Format: uuid */
            id: string;
            /** @enum {string} */
            reason: "no_animal" | "unclear" | "ambiguous" | "outside" | "paused" | "failed";
            /** @enum {string} */
            settlement: "used" | "returned" | "carryover";
            species: {
                scientificName: string;
                commonName?: {
                    zh: string;
                    en: string;
                };
            } | null;
        };
        CardDecision: {
            /** Format: uuid */
            id: string;
            /** @enum {string} */
            status: "pending" | "collected" | "discarded";
            /** Format: date-time */
            discardedAt?: string;
            /** Format: date-time */
            expiresAt: string;
            /** @description This request performed the manual save. Deduplicate playback by card ID. */
            original: boolean;
            receipt: components["schemas"]["CollectionReceipt"];
            currentCopies?: number | null;
        };
        CollectionReceipt: {
            /** @enum {string} */
            method: "manual" | "automatic";
            /** Format: date-time */
            collectedAt: string;
            /** Format: date */
            gameDay: string;
            commonName: {
                zh: string;
                en: string;
            };
            /** @enum {string} */
            rarity: "common" | "uncommon" | "rare" | "epic" | "legendary";
            dailyXp: number;
            firstDiscovery?: boolean;
            firstXp: number;
            level: number;
            levelUp: boolean;
            progress: number;
            nextLevelXp: number;
            totalXp: number;
            copies: number;
            collectedSpecies: number;
            openSpecies: number;
        } | null;
        CardDeletion: {
            /** Format: uuid */
            remaining: string | null;
            /** Format: date-time */
            deletedAt: string;
        };
        DexPage: {
            /** Format: date-time */
            serverTime: string;
            /** Format: date-time */
            nextDeadline: string | null;
            unread: boolean;
            openSpecies: number;
            collectedSpecies: number;
            next: string | null;
            /** @enum {string} */
            section: "open" | "paused";
            /** @enum {string} */
            order: "recent" | "rarity" | "ovr";
            pausedSpecies: number;
            restart: boolean;
            entries: {
                /** Format: uuid */
                key: string;
                available: boolean;
                clue: {
                    zh: string;
                    en: string;
                } | null;
                silhouettePng?: string;
                /** @enum {string} */
                silhouette: "fish" | "bird" | "butterfly" | "spider" | "turtle" | "frog" | "quadruped" | "animal";
                /** @enum {string} */
                rarity: "common" | "uncommon" | "rare" | "epic" | "legendary";
                /** Format: uuid */
                coverId: string | null;
                copies: number;
                commonName: {
                    zh: string;
                    en: string;
                } | null;
                unread: boolean;
            }[];
        };
        DexCard: {
            /** Format: uuid */
            id: string;
            /** Format: date */
            foundOn: string;
            range?: components["schemas"]["SpeciesRange"];
            discovery?: {
                latitude: number;
                longitude: number;
            } | null;
            nickname: string;
            /** @enum {string} */
            rarity: "common" | "uncommon" | "rare" | "epic" | "legendary";
            introduction: {
                zh: string;
                en: string;
            };
            fact: {
                zh: string;
                en: string;
            };
            stats: number[];
            identification: {
                scientificName: string;
                commonName: {
                    zh: string;
                    en: string;
                };
                traits: {
                    zh: string;
                    en: string;
                }[];
                guide: {
                    zh: string;
                    en: string;
                };
            };
            copies: number;
            position: number;
            /** Format: uuid */
            previous: string | null;
            /** Format: uuid */
            next: string | null;
        };
        ReadMarker: {
            unread: boolean;
        };
        GrowthSummary: {
            today: {
                /** @description Accepted scans on this account day, including pending and returned scans */
                scans: number;
                used: number;
                /** @description Refunds and cross-day credits confirmed today, excluding manual grants */
                returned: number;
                xp: number;
                discoveries: number;
                cards: number;
                thumbnails: {
                    /** Format: uuid */
                    id: string;
                    commonName: {
                        zh: string;
                        en: string;
                    };
                }[];
            };
            /** Format: date */
            joinedOn: string;
            /** Format: date-time */
            serverTime: string;
            /** Format: date-time */
            nextDeadline: string | null;
            /** Format: date-time */
            resetAt: string;
            allowance: number;
            dailyRemaining: number;
            extraRemaining: number;
            species: number;
            rare: number;
            cards: number;
            unread: boolean;
            level: number;
            totalXp: number;
            progress: number;
            nextLevelXp: number;
            rewards: {
                common: number;
                uncommon: number;
                rare: number;
                epic: number;
                legendary: number;
                first: number;
            };
            streak: number;
            longest: number;
            /** @description Oldest first, ending with today in the account time zone */
            days: {
                /** Format: date */
                date: string;
                explored: boolean;
            }[];
        };
        PlayerProfile: {
            nickname: string;
            avatar: {
                /** @enum {string} */
                official: "fox" | "rabbit" | "cat";
            } | {
                /** Format: uuid */
                version: string;
                /** Format: uuid */
                cardId: string | null;
            };
            cards: {
                /** Format: uuid */
                id: string;
                /** Format: uuid */
                speciesId: string;
                commonName: {
                    zh: string;
                    en: string;
                };
                /** Format: date */
                collectedOn: string;
                /** @enum {string} */
                rarity: "common" | "uncommon" | "rare" | "epic" | "legendary";
            }[];
            total: number;
            /** Format: uuid */
            next: string | null;
            restart: boolean;
        };
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export type operations = Record<string, never>;
