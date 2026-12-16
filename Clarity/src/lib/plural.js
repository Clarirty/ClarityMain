/** "1 ticket" / "3 tickets": concordancia en singular o plural (sin "(s)"). */
export const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
