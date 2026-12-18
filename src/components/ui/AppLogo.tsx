import React from "react";

export function AppLogo({
  className = "h-8 w-8 object-contain shrink-0",
}: {
  className?: string;
}) {
  return (
    <>
      <img
        src="/logo.png"
        alt="Skuterran"
        className={`logo-for-dark ${className}`}
      />
      <img
        src="/logo-light.png"
        alt="Skuterran"
        className={`logo-for-light ${className}`}
      />
    </>
  );
}
