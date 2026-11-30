"use client";

/** Tombol submit yang minta konfirmasi dulu. */
export function ConfirmButton({ message, children, ...props }: { message: string } & React.ComponentProps<"button">) {
  return (
    <button
      type="submit"
      {...props}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
