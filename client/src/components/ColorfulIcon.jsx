/**
 * ColorfulIcon - A wrapper for Lucide icons that adds multi-color gradients.
 * 
 * @param {Object} props
 * @param {any} props.icon - The Lucide icon component
 * @param {number} [props.size=20] - Size of the icon
 * @param {string} [props.className=""] - Additional tailwind classes
 * @param {string} [props.gradientId="gradient-1"] - ID for the gradient to use
 * @param {string} [props.variant="1"] - Variant: "1" (Blue-Teal), "2" (Teal-Sky), "3" (Amber-Orange)
 */
const ColorfulIcon = ({ icon: Icon, size = 20, className = "", variant = "1", ...props }) => {
    const gradientId = `icon-gradient-${variant}`;

    // Gradient definitions based on variants defined in CSS or here
    const getGradients = () => {
        switch (variant) {
            case "2":
                return { start: "var(--icon-g2-start)", end: "var(--icon-g2-end)" }; // Teal-Sky
            case "3":
                return { start: "var(--icon-g3-start)", end: "var(--icon-g3-end)" }; // Amber-Orange
            case "1":
            default:
                return { start: "var(--icon-g1-start)", end: "var(--icon-g1-end)" }; // Blue-Teal
        }
    };

    const colors = getGradients();

    return (
        <div className={`icon-container ${className}`} {...props}>
            <svg width="0" height="0" className="absolute">
                <defs>
                    <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor={colors.start} />
                        <stop offset="100%" stopColor={colors.end} />
                    </linearGradient>
                </defs>
            </svg>
            <Icon
                size={size}
                className="transition-all duration-300"
                style={{ stroke: `url(#${gradientId})` }}
            />
        </div>
    );
};

export default ColorfulIcon;
