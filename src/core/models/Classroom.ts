/**
 * @file Classroom.ts
 * @module core/models
 *
 * Responsibility: Domain model of an exam room and its seating capacity. Whether a room is
 * free in a slot is answered by Schedule.isRoomFree (SR-05).
 *
 * Owner: Mehmet Çağan Karataş (model, D2-2)
 * References: uml.png (Classroom), SRS FR-03, SR-03, SR-05
 */

export class Classroom {
  constructor(
    /** Identifier as written in the input file, e.g. "Classroom_01". */
    public readonly classroomId: string,
    /** Number of seats; must be a positive integer. */
    public readonly capacity: number,
  ) {}
}
