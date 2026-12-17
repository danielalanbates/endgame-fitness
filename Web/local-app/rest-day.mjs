// rest-day.mjs — what a rest day asks for, written out before the player taps Start (7.52.0).
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. https://batesai.org · help@batesai.org
//
// The program never programs a rest day: the only thing on it is an optional easy walk, and the app plans it in minutes
// (the same 20-minute "Easy Walk" the Start button opens), not in calories or steps. The app tracks no calorie burn and no
// steps, so the target shown is the walk's minutes. Before 7.52.0 the 20 minutes only appeared after Start (Daniel, 2026-12-17).
// One constant feeds both the card and the session it starts, so they can't disagree.

export const REST_WALK = Object.freeze({ name: "Easy Walk", minutes: 20 });

/** The session the rest-day Start button opens. */
export const restWalkSession = () => ({ workoutType: "Steps Walk", exercises: [`${REST_WALK.name} ${REST_WALK.minutes} min`], estimatedDuration: REST_WALK.minutes });

/** Plain words for the card: the target first, then why it is light. */
export const restDayTarget = () => `Today's target: an easy ${REST_WALK.minutes}-minute walk, at a pace where you can talk.`;
export const restDayWhy = "It's optional, helps you recover and adds no training load.";
export const restWalkButton = () => `Start ${REST_WALK.minutes}-Min Walk`;
