import { describe, it, expect } from "bun:test";
import { plusPreview } from "./plus";

describe("AdventNet Plus preview rules", () => {
  it("proposes ten combined daily free game questions", () => {
    expect(plusPreview.freeGameQuestionsPerDay).toBe(10);
  });
  it("does not enable payments", () => {
    expect(plusPreview.paymentsEnabled).toBe(false);
  });
  it("does not invent an approved price", () => {
    expect(plusPreview.price).toBeNull();
  });
  it("leaves administrator-configurable AI allowances unconfirmed", () => {
    expect(plusPreview.freeAiQuestionsPerDay).toBeNull();
    expect(plusPreview.plusAiQuestionsPerDay).toBeNull();
  });
});