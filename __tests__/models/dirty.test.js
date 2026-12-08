import mockFetch from "../../__mock__/fetch.js";
import { Models, connector } from "index";

const { IdentityMap } = connector;

class Article extends Models.Base {
  static identity = "Article";
  static resources = { url: "/articles" };

  static attributes = {
    title: { type: "String" },
    publishedAt: { remoteName: "published_at", type: "Date" },
  };
}

const oldFetch = window.fetch;

// the 1st find puts the object in the identity map, the 2nd overwrites it with
// fresh server state — the object returned by the 1st one is now "dirty"
const findTwice = async (first, second) => {
  mockFetch(first);
  const article = await Article.find(1);
  mockFetch(second);
  await Article.find(1);
  return article;
};

afterEach(() => {
  window.fetch = oldFetch;
  IdentityMap.clear();
});

describe("#changes", () => {
  it("is empty when nothing changed on the server", async () => {
    const article = await findTwice(
      { id: 1, title: "Same", published_at: "2026-01-15T10:00:00Z" },
      { id: 1, title: "Same", published_at: "2026-01-15T10:00:00Z" },
    );
    expect(article.changes()).toEqual({});
  });

  it("reports the server value as 'is' and the local one as 'was'", async () => {
    const article = await findTwice(
      { id: 1, title: "Old" },
      { id: 1, title: "New" },
    );
    expect(article.changes()).toEqual({ title: { is: "New", was: "Old" } });
  });

  it("compares dates by value, not by reference", async () => {
    const article = await findTwice(
      { id: 1, published_at: "2026-01-15T10:00:00Z" },
      { id: 1, published_at: "2026-01-15T10:00:00Z" },
    );
    expect(article.changes().publishedAt).toBe(undefined);
  });

  it("reports a date that actually moved", async () => {
    const article = await findTwice(
      { id: 1, published_at: "2026-01-15T10:00:00Z" },
      { id: 1, published_at: "2026-03-01T10:00:00Z" },
    );
    expect(article.changes().publishedAt.is).toEqual(
      new Date("2026-03-01T10:00:00Z"),
    );
  });

  it("diffs against an explicit server copy when one is given", async () => {
    const article = await findTwice(
      { id: 1, title: "Old" },
      { id: 1, title: "New" },
    );
    const fresher = new Article({ id: 1, title: "Fresher" });
    expect(article.changes(fresher)).toEqual({
      title: { is: "Fresher", was: "Old" },
    });
  });

  it("is empty when there is no server copy to diff against", async () => {
    const article = await findTwice({ id: 1 }, { id: 1 });
    expect(article.changes(null)).toEqual({});
    expect(article.changes(article)).toEqual({});
  });
});

describe("#applyChanges", () => {
  it("adopts the server state", async () => {
    const article = await findTwice(
      { id: 1, title: "Old" },
      { id: 1, title: "New" },
    );
    article.applyChanges();
    expect(article.title).toEqual("New");
    expect(article.changes()).toEqual({});
  });
});

describe("custom store", () => {
  const store = new Map();

  class StoredArticle extends Article {
    static add(record) {
      store.set(record.id, record);
    }

    static byId(id) {
      return store.get(id) ?? null;
    }
  }

  afterEach(() => store.clear());

  it("keeps fetched records in the overridden store, not the IdentityMap", async () => {
    mockFetch({ id: 1, title: "Old" });
    const article = await StoredArticle.find(1);
    expect(store.get(1)).toBe(article);
    expect(IdentityMap.find("Article", 1)).toBe(null);
  });

  it("diffs against the record the store recalls", async () => {
    mockFetch({ id: 1, title: "Old" });
    const article = await StoredArticle.find(1);
    store.set(1, new StoredArticle({ id: 1, title: "New" }));
    expect(article.changes()).toEqual({ title: { is: "New", was: "Old" } });
    article.applyChanges();
    expect(article.title).toEqual("New");
  });
});
