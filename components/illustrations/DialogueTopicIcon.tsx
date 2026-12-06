import { COLORS } from "./palette";
import { Svg } from "./Svg";
import type { IllustrationProps } from "./Svg";
import type { DialogueTopic } from "@/types/dialogue";

const person = (cx: number, cy: number, r: number, fill: string) => (
  <g key={`${cx}-${cy}`}>
    <circle cx={cx} cy={cy} r={r} fill={fill} />
    <path d={`M${cx - r - 4} ${cy + r * 2 + 8}a${r + 4} ${r + 4} 0 0 1 ${(r + 4) * 2} 0z`} fill={COLORS.white} />
  </g>
);

function Art({ topic }: { topic: DialogueTopic }) {
  switch (topic) {
    case "introduce":
      return <>{[person(20, 22, 7, COLORS.blue), person(44, 22, 7, COLORS.yellow)]}</>;
    case "order-food":
      return (
        <>
          <path d="M12 28h30v10a15 15 0 0 1-30 0z" fill={COLORS.yellowTint} />
          <path d="M42 31h4a6 6 0 0 1 0 12h-5" />
          <path d="M20 12c-2 3 2 5 0 8M28 12c-2 3 2 5 0 8M36 12c-2 3 2 5 0 8" strokeWidth={2} />
        </>
      );
    case "shopping":
      return (
        <>
          <path d="M23 24v-4a9 9 0 0 1 18 0v4" />
          <rect x={12} y={24} width={40} height={30} rx={7} fill={COLORS.red} />
        </>
      );
    case "directions":
      return (
        <>
          <path d="M30 8v50" />
          <path d="M30 14h20l7 7-7 7H30z" fill={COLORS.blue} />
          <path d="M30 34H14l-7 7 7 7h16z" fill={COLORS.green} />
        </>
      );
    case "appointment":
      return (
        <>
          <rect x={9} y={14} width={46} height={40} rx={8} fill={COLORS.white} />
          <path d="M9 22a8 8 0 0 1 8-8h30a8 8 0 0 1 8 8v6H9z" fill={COLORS.red} />
          <path d="M20 8v10M44 8v10M22 42l7 7 13-14" />
        </>
      );
    case "form":
      return (
        <>
          <rect x={13} y={10} width={38} height={46} rx={7} fill={COLORS.white} />
          <rect x={24} y={5} width={16} height={11} rx={4} fill={COLORS.yellow} />
          <path d="M21 28h22M21 37h22M21 46h13" />
        </>
      );
    case "phone":
      return (
        <>
          <rect x={18} y={6} width={28} height={52} rx={8} fill={COLORS.blueTint} />
          <rect x={23} y={14} width={18} height={26} rx={3} fill={COLORS.white} />
          <circle cx={32} cy={49} r={3} fill={COLORS.blue} stroke="none" />
        </>
      );
    case "family":
      return <>{[person(18, 20, 6, COLORS.blue), person(46, 20, 6, COLORS.red), person(32, 32, 5, COLORS.yellow)]}</>;
    case "daily-routine":
      return (
        <>
          <circle cx={32} cy={32} r={11} fill={COLORS.yellow} />
          <path d="M32 8v8M32 48v8M8 32h8M48 32h8M15 15l6 6M43 43l6 6M49 15l-6 6M21 43l-6 6" />
        </>
      );
    case "health":
      return (
        <>
          <rect x={10} y={10} width={44} height={44} rx={10} fill={COLORS.white} />
          <path d="M27 18h10v9h9v10h-9v9H27v-9h-9V27h9z" fill={COLORS.red} />
        </>
      );
    case "transport":
      return (
        <>
          <rect x={12} y={8} width={40} height={42} rx={8} fill={COLORS.yellow} />
          <rect x={17} y={14} width={30} height={16} rx={3} fill={COLORS.white} />
          <circle cx={21} cy={40} r={3} fill={COLORS.white} />
          <circle cx={43} cy={40} r={3} fill={COLORS.white} />
          <path d="M18 50v6M46 50v6" />
        </>
      );
    case "housing":
      return (
        <>
          <path d="M10 30 32 10l22 20" />
          <path d="M16 26v28h32V26L32 12z" fill={COLORS.blueTint} />
          <rect x={27} y={38} width={10} height={16} rx={2} fill={COLORS.white} />
        </>
      );
    case "work":
      return (
        <>
          <path d="M24 20v-5a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v5" />
          <rect x={9} y={20} width={46} height={32} rx={7} fill={COLORS.brown} />
          <path d="M9 34h46" />
        </>
      );
    case "authorities":
      return (
        <>
          <path d="M8 24 32 10l24 14z" fill={COLORS.greenTint} />
          <path d="M14 28v20M25 28v20M39 28v20M50 28v20" />
          <rect x={8} y={50} width={48} height={6} rx={2} fill={COLORS.green} />
        </>
      );
    default:
      return (
        <>
          <circle cx={22} cy={22} r={10} fill={COLORS.yellow} />
          <path d="M16 50a10 10 0 0 1 2-19 13 13 0 0 1 25 3 9 9 0 0 1 1 16z" fill={COLORS.white} />
        </>
      );
  }
}

/** Small illustration for a dialogue topic. */
export default function DialogueTopicIcon({
  topic,
  size = 64,
  className,
  title,
}: IllustrationProps & { topic: DialogueTopic }) {
  return (
    <Svg viewBox="0 0 64 64" size={size} className={className} title={title}>
      <Art topic={topic} />
    </Svg>
  );
}
