import {
  createActionSchema, element, form, label, input, button, p,
  type ActionBuilder, type AppConfig,
} from "Rel3c";
import { hasNicknameText } from "../../shared/protocol/join.js";
import type { JoinSendFailure, JoinSendResult } from "../network/requests.js";

export type NicknameState = {
  nicknameDraft: string;
  feedback: string;
};

const isString = (value: unknown): value is string => typeof value === "string";

const defineActions = ({ action }: ActionBuilder<NicknameState>) => ({
  editNickname: action(isString, (draft, nickname) => {
    draft.nicknameDraft = nickname;
    draft.feedback = "";
  }),
  showFeedback: action(isString, (draft, feedback) => {
    draft.feedback = feedback;
  }),
});

const schema = createActionSchema<NicknameState>({ version: "nickname/1" })(defineActions);

const failures: Record<JoinSendFailure, string> = {
  empty_nickname: "Enter a nickname before joining.",
  not_connected: "The connection is not ready. Keep your nickname and try again when connected.",
  too_large: "This request is too large. Shorten your nickname and try again.",
  send_failed: "The join request could not be sent. Your nickname has been kept.",
  request_id_exhausted: "This connection cannot send more requests. Reload the page to connect again.",
};

// Returns configuration for the existing app; it creates no app or socket.
export function createNicknameScreen(
  sendJoin: (nickname: string) => JoinSendResult,
): AppConfig<NicknameState, ReturnType<typeof defineActions>> & { schema: typeof schema } {
  return {
    initialState: { nicknameDraft: "", feedback: "" },
    schema,
    view: (context) => element("main", { class: "nickname-screen" },
      element("h1", "Bombing Bad"),
      form({
        class: "nickname-form",
        on: {
          submit: (event) => {
            event.preventDefault();
            const nickname = context.state.nicknameDraft;
            if (!hasNicknameText(nickname)) {
              context.actions.showFeedback(failures.empty_nickname);
              return;
            }
            // Network effects run in the UI callback, never in recorded actions.
            const result = sendJoin(nickname);
            context.actions.showFeedback(result.ok ? "Join request sent." : failures[result.reason]);
          },
        },
      },
        label({ for: "nickname" }, "What is your nickname?"),
        input({
          id: "nickname", name: "nickname", type: "text", autocomplete: "nickname",
          dir: "auto", value: context.bind.nicknameDraft,
          "aria-describedby": "nickname-feedback",
          onText: (value) => context.actions.editNickname(value.value),
        }),
        button({ type: "submit" }, "Join"),
        p({ id: "nickname-feedback", role: "status", "aria-live": "polite" }, context.bind.feedback),
      ),
    ),
  };
}
