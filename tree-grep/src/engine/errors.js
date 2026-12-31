export class QueryError extends Error {
  constructor(message, position = 0) {
    super(message);
    this.name = "QueryError";
    this.position = position;
  }
}

export class TreeError extends Error {
  constructor(message) {
    super(message);
    this.name = "TreeError";
  }
}
