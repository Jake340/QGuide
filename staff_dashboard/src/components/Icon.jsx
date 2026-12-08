// Simple line icons for the dashboard (stroke follows the text colour).
const PATHS = {
    queue: (
        <>
            <path d="M4 6h16" />
            <path d="M4 12h16" />
            <path d="M4 18h10" />
        </>
    ),
    walkin: (
        <>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 8v8M8 12h8" />
        </>
    ),
    history: (
        <>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" />
        </>
    ),
    patients: (
        <>
            <rect x="4" y="3" width="16" height="18" rx="2" />
            <circle cx="12" cy="10" r="3" />
            <path d="M8 17c.8-1.8 2.2-2.7 4-2.7s3.2.9 4 2.7" />
        </>
    ),
    clinic: (
        <>
            <path d="M3 21h18" />
            <path d="M5 21V8l7-4 7 4v13" />
            <path d="M10 21v-4h4v4" />
            <path d="M12 8v4M10 10h4" />
        </>
    ),
    staff: (
        <>
            <circle cx="9" cy="8" r="3" />
            <path d="M3 20c.6-3.4 2.9-5.2 6-5.2s5.4 1.8 6 5.2" />
            <circle cx="17" cy="9" r="2.4" />
            <path d="M16.5 14.2c2.4.2 4 1.7 4.5 4.3" />
        </>
    ),
    audit: (
        <>
            <path d="M3.5 12a8.5 8.5 0 1 0 2.5-6" />
            <path d="M3 4v4h4" />
            <path d="M12 8v4l3 2" />
        </>
    ),
    logout: (
        <>
            <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" />
            <path d="M10 16l-4-4 4-4" />
            <path d="M6 12h10" />
        </>
    ),
    tv: (
        <>
            <rect x="3" y="5" width="18" height="12" rx="2" />
            <path d="M8 21h8M12 17v4" />
        </>
    ),
    ticket: (
        <>
            <path d="M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4Z" />
            <path d="M14 5v12" strokeDasharray="2 2" />
        </>
    ),
    clock: (
        <>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 3" />
        </>
    ),
    megaphone: (
        <>
            <path d="M4 10v4a1 1 0 0 0 1 1h2l8 4V5L7 9H5a1 1 0 0 0-1 1Z" />
            <path d="M18 9a4 4 0 0 1 0 6" />
            <path d="M8 15l1 4" />
        </>
    ),
    pulse: <path d="M3 12h4l2-5 4 10 2-5h6" />,
    check: (
        <>
            <circle cx="12" cy="12" r="9" />
            <path d="M8 12.5l2.5 2.5L16 9.5" />
        </>
    )
};

export function Icon({ name, size = 18 }) {
    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
        >
            {PATHS[name] || PATHS.queue}
        </svg>
    );
}
