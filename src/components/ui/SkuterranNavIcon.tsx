import React from "react";

export function SkuterranNavIcon({
  className = "h-5 w-5",
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 64 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Wing */}
      <path
        d="M4 11h24a3 3 0 0 1 0 6H9.5l3 5H24a3 3 0 0 1 0 6H15l3.5 5H26"
        stroke="currentColor"
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Lightning bolt */}
      <path
        d="M47 4L33 22h10l-4 14 17-19H46l1-13Z"
        stroke="currentColor"
        strokeWidth="4"
        strokeLinejoin="round"
      />
    </svg>
  );
}
