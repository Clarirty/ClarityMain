import React from "react";
import "./Avatar.css";

/**
 * Componente Avatar
 *
 * @param {string} src      - URL de la imagen
 * @param {string} alt      - Texto alternativo
 * @param {string} name     - Nombre del usuario (genera iniciales si no hay imagen)
 * @param {string} size     - "xs" | "sm" | "md" | "lg" | "xl"
 * @param {string} status   - "online" | "offline" | "busy" | null (sin indicador)
 * @param {string} variant  - "circle" | "rounded"
 */
const Avatar = ({
  src,
  alt,
  name,
  size = "md",
  status,
  variant = "circle",
  className = "",
  ...props
}) => {
  /** Genera las iniciales a partir del nombre */
  const getInitials = (fullName) => {
    if (!fullName) return "?";
    const parts = fullName.trim().split(" ");
    if (parts.length === 1) return parts[0][0].toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  const classes = [
    "avatar",
    `avatar--${size}`,
    `avatar--${variant}`,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={classes} {...props}>
      {src ? (
        <img src={src} alt={alt || name || "Avatar"} className="avatar__img" />
      ) : (
        <span className="avatar__initials" aria-label={name}>
          {getInitials(name)}
        </span>
      )}
      {status && (
        <span className={`avatar__status avatar__status--${status}`} aria-label={`Estado: ${status}`} />
      )}
    </div>
  );
};

export default Avatar;
