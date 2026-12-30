import {
  Bookmark,
  Send,
  MessagesSquare,
  Trophy,
  ArrowUpRight,
} from "lucide-react";
import { lane, useBoard } from "./tracker/data";
const stages = [
  ["Saved", Bookmark],
  ["Applied", Send],
  ["Interview", MessagesSquare],
  ["Offer", Trophy],
] as const;
export function Pipeline() {
  const board = useBoard();
  return (
    <div className="pipeline" aria-label="Applications by current stage">
      {stages.map(([name, Icon]) => (
        <a href={"#applications/stage/" + name} key={name}>
          <Icon />
          <span>{name}</span>
          <b>
            {board.data
              ? board.data.filter((row) => lane(row.stage) === name).length
              : "–"}
          </b>
          <ArrowUpRight />
        </a>
      ))}
    </div>
  );
}
