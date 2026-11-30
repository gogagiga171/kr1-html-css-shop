(async () => {
    const products = await window.productsReady;
    const categories = window.categories;
    const params = new URLSearchParams(location.search);
    const product = products.find(item => item.name === params.get("name"));
    const detail = document.querySelector("#product-detail");
    const breadcrumb = document.querySelector("#product-breadcrumb");
    const reviewsSection = document.querySelector("#reviews");
    if (!detail) return;

    if (!product) {
        detail.innerHTML = '<div class="empty-state"><h1>ТОВАР НЕ НАЙДЕН</h1><p>Проверьте ссылку или вернитесь в каталог.</p><a class="button button--primary" href="catalog.html">В КАТАЛОГ</a></div>';
        if (reviewsSection) reviewsSection.hidden = true;
        return;
    }

    document.title = `${product.name} — купить в INSTRUMENTAL`;
    const productDescription = `${product.description}. Цена: ${product.price.toLocaleString("ru-RU")} ₽. Категория: ${categories[product.category] || "Инструменты"}.`;
    document.querySelector('meta[name="description"]')?.setAttribute("content", productDescription.slice(0, 300));
    document.querySelector('meta[property="og:title"]')?.setAttribute("content", document.title);
    document.querySelector('meta[property="og:description"]')?.setAttribute("content", productDescription.slice(0, 300));
    const schema = {"@context":"https://schema.org","@type":"Product",name:product.name,description:product.description,image:product.image,category:categories[product.category] || product.category,offers:{"@type":"Offer",priceCurrency:"RUB",price:String(product.price),url:location.href}};
    const schemaNode=document.createElement("script");schemaNode.type="application/ld+json";schemaNode.textContent=JSON.stringify(schema);document.head.append(schemaNode);
    if (breadcrumb) breadcrumb.textContent=product.name;
    detail.innerHTML=`<div class="product-detail__layout"><div class="product-detail__image-wrapper"><img class="product-detail__image" src="${product.image}" alt="${product.alt || product.name}"></div><div class="product-detail__info"><p class="eyebrow">INSTRUMENTAL / ITEM DETAILS</p><h1>${product.name}</h1><p class="product-detail__description">${product.description}</p><p class="product-detail__category">Категория: ${categories[product.category] || "Инструменты"}</p><p class="product-card__price">${product.price.toLocaleString("ru-RU")} ₽</p><button class="button button--primary product-detail__order-button product-card__button" type="button" data-product="${product.name}" data-price="${product.price.toLocaleString("ru-RU")} ₽" data-image="${product.image}">ОФОРМИТЬ ЗАЯВКУ ↗</button><a class="text-link" href="catalog.html">← ВЕРНУТЬСЯ В КАТАЛОГ</a></div></div>`;

    const form=document.querySelector("#review-form"),list=document.querySelector("#reviews-list"),summary=document.querySelector("#reviews-summary"),message=document.querySelector("#review-message");
    if (!form || !list || !summary || !message) return;
    async function getReviews(){const response=await fetch(`/api/reviews?product=${encodeURIComponent(product.name)}`);if(!response.ok)throw new Error("Review API error");return response.json();}
    async function renderReviews(){
        try {
            const reviews=await getReviews();
            summary.textContent=reviews.length?`Средняя оценка: ${(reviews.reduce((s,r)=>s+s.rating,0)/reviews.length).toFixed(1)} из 5 · Отзывов: ${reviews.length}`:"Пока нет отзывов. Будьте первым!";
            list.replaceChildren();
            reviews.forEach(review=>{const card=document.createElement("article");card.className="review-card";const title=document.createElement("h4");title.textContent=review.author;const rating=document.createElement("p");rating.className="review-card__rating";rating.textContent=`Оценка: ${review.rating} из 5`;const body=document.createElement("p");body.textContent=review.text;const date=document.createElement("time");date.textContent=new Date(review.date).toLocaleDateString("ru-RU");card.append(title,rating,body,date);list.append(card);});
        } catch(error) {console.error(error);summary.textContent="Не удалось загрузить отзывы. Проверьте соединение с сервером.";}
    }
    form.addEventListener("submit",async event=>{
        event.preventDefault();const data=new FormData(form);const author=String(data.get("author")||"").trim();const text=String(data.get("text")||"").trim();const rating=Number(data.get("rating"));
        if(!author||!text||!Number.isInteger(rating)||rating<1||rating>5){message.textContent="Проверьте заполнение формы.";return;}
        const submit=form.querySelector('button[type="submit"]');if(submit)submit.disabled=true;
        try{const response=await fetch("/api/reviews",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({product_name:product.name,author,text,rating})});if(!response.ok)throw new Error("Could not save review");form.reset();message.textContent="Отзыв сохранён.";await renderReviews();}
        catch(error){console.error(error);message.textContent="Не удалось сохранить отзыв. Проверьте соединение с сервером.";}
        finally{if(submit)submit.disabled=false;}
    });
    await renderReviews();
})();
