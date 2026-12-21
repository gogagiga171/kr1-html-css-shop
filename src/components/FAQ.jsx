import { useState } from "react";
import { Link } from "react-router-dom";
import { questions } from "./faq-data";

const categories = [
  ["all", "Все вопросы"],
  ["orders", "Заказы"],
  ["payment", "Оплата"],
  ["delivery", "Доставка"],
  ["returns", "Возврат"],
];

function FAQItem({ question, answer }) {
  const [open, setOpen] = useState(false);
  const [before, after] = answer.split("«Контакты»");
  return (
    <article className="faq-item">
      <h3>
        <button
          className="faq-item__question"
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {question}
          <span className="faq-item__icon" aria-hidden="true">
            +
          </span>
        </button>
      </h3>
      <div className="faq-item__answer" hidden={!open}>
        <p>
          {before}
          {after !== undefined && (
            <>
              {" "}
              <Link to="/contacts.html">«Контакты»</Link> {after.trimStart()}
            </>
          )}
        </p>
      </div>
    </article>
  );
}

export default function FAQ() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const search = query.trim().toLocaleLowerCase("ru");
  const results = questions.filter(
    (item) =>
      (category === "all" || category === item.category) &&
      `${item.question} ${item.answer}`
        .toLocaleLowerCase("ru")
        .includes(search),
  );

  return (
    <section className="section" aria-labelledby="faq-title">
      <form
        className="faq-search"
        role="search"
        onSubmit={(event) => event.preventDefault()}
      >
        <input
          aria-label="Поиск по вопросам"
          className="faq-search__input"
          type="search"
          placeholder="Например, как оформить заказ?"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <button className="button button--primary" type="submit">
          Найти
        </button>
      </form>
      <h2 className="section__title" id="faq-title">
        ЧАСТО ЗАДАВАЕМЫЕ ВОПРОСЫ
      </h2>
      <div className="faq-categories" aria-label="Категории вопросов">
        {categories.map(([id, label]) => (
          <button
            key={id}
            type="button"
            className="faq-category"
            aria-pressed={category === id}
            onClick={() => setCategory(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="faq-list">
        {results.map((item) => (
          <FAQItem key={item.question} {...item} />
        ))}
      </div>
      {!results.length && (
        <p className="faq-empty" role="status">
          По вашему запросу ничего не найдено. Попробуйте изменить поисковую
          фразу.
        </p>
      )}
    </section>
  );
}
