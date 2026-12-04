import type { SVGAttributes } from 'react';

/** Two interlocking rings: a neutral mark for the Jalan Berdua admin. */
export default function AppLogoIcon(props: SVGAttributes<SVGElement>) {
    return (
        <svg
            {...props}
            viewBox="0 0 40 40"
            fill="none"
            stroke="currentColor"
            strokeWidth="3.5"
            aria-hidden="true"
            xmlns="http://www.w3.org/2000/svg"
        >
            <circle cx="15" cy="21" r="9.5" />
            <circle cx="25" cy="21" r="9.5" />
        </svg>
    );
}
