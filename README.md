# 🧐 What is restmo?

restmo is a model layer for JavaScript apps that talk to a REST API.

Inspired by Rails' ActiveRecord, models declare their attributes and validations, fetch and persist themselves over HTTP, and show how they differ from the server's copy.

# 🤝 Dependencies

restmo has no dependencies.

# 📲 Installation

```bash
$ npm install --save restmo
```

# ⚙️ Configuration

```javascript
import { Config } from "restmo";

// sent as the Authorization header in all requests
Config.authorizationHeader = "Bearer XXX";

// prepended to the URL of all requests
Config.protocolWithHost = "http://localhost:3000";

// send and receive cookies by a CORS request
Config.cookiesByCORS = true;  // false by default

Config.locale = "pl";  // "en" by default

// default scope for all models: picks resources[scope].url, e.g. "admin" → resources.admin.url
Config.scope = "admin";  // null by default
```

# 🎮 Usage

## Anatomy of the model 💀

An exemplary model can look like this:

```javascript
// models/Coupon.js

import { Models } from "restmo";

class Coupon extends Models.Base {
  // Required. Lowercased, it gives the root key of a request body ("coupon"),
  // the default URL ("/coupons") and the toKey() prefix ("coupon_25").
  // A static remoteName, if set, replaces it in the first two.
  static identity = "Coupon";

  // (optional) these override Config's values; set authorizationHeader to null
  // to send none, e.g. when protocolWithHost points at a third-party API
  static protocolWithHost = "https://myapp.test";
  static authorizationHeader = "Bearer YYY";

  // You can fetch the same type of resource from different API endpoints.
  // These endpoints can be defined using resources property.
  static resources = {
    url: "/user/coupons",
    admin: {
      url: "/admin/plans/:planId/coupons",
      paginate: { per: 100, param: "current-page" }
    }
  };

  // This property stores information about the model's attributes
  static attributes = {
    stripeId: {
      // Specify if different than the value returned via API
      remoteName: "stripe_id",
      // Values are converted to this type on assignment.
      // Available: Date, Integer, Float, Boolean, Number, String
      type: "String",
      // Available validators: Absence, Confirmation, Exclusion,
      // Format, Inclusion, Length, Numericality, Presence, Size
      validations: {
        presence: true,
        format: {
          with: /^my-project-([0-9a-z-]+)$/
        }
      }
    },
    percentOff: {
      remoteName: "percent_off",
      type: "Integer",
      validations: {
        // a validator can run conditionally
        presence: { if: o => o.amountOff == null },
        numericality: {
          greater_than_or_equal_to: 0,
          less_than_or_equal_to: 100
        }
      }
    },
    amountOff: {
      remoteName: "amount_off",
      // money in cents (2000 = $20.00): integers keep the math exact
      type: "Integer",
      validations: {
        presence: { if: o => o.percentOff == null },
        numericality: {
          greater_than_or_equal_to: 0
        }
      }
    },
    duration: {
      type: "String",
      validations: {
        presence: true,
        inclusion: {
          in: ["forever", "once", "repeating"]
        }
      }
    },
    redeemBy: {
      remoteName: "redeem_by",
      type: "Date"
    }
  };

  // It contains names of custom validation methods
  static validate = ["futureRedeemBy"];

  futureRedeemBy() {
    if (this.redeemBy === null) return;
    if (this.redeemBy <= new Date()) {
      this.addErrorMessage("should be in the future", { for: "redeemBy" });
    }
  }
}

export default Coupon;
```

## Fetching a collection of resources 👨‍👩‍👧‍👦

### Specifying a scope 🔎

Pass a scope as `resource`, e.g. `Coupon.get("all", {resource: "admin"})`, or set a default one with `Config.scope`.

### Response formats 𝌮

restmo can handle responses in 2 JSON formats.

#### 1. an array of resources

```json
[
  {
    "id":101,
    "stripe_id":"my-project-20-dollar-off",
    "amount_off":2000,
    "currency":"USD",
    "duration":"once",
    "percent_off":null,
    "redeem_by":null,
    "created_at":"2017-12-19T14:42:18.000Z",
    "updated_at":"2017-12-19T14:42:18.000Z"
  },
  ...
]
```

If the resource has `paginate: { per }`, pass the total number of records as `total` or `count` to fetch all pages.

```javascript
Coupon.get("all", {resource: "admin", planId: 6, total: 603}).then(coupons => {});
// GET "/admin/plans/6/coupons?current-page=1"
// GET "/admin/plans/6/coupons?current-page=2"
// GET "/admin/plans/6/coupons?current-page=3"
// ...
```

#### 2. with `resources` and `count` keys

```json
{
  "resources": [
    {
      "id":101,
      "stripe_id":"my-project-20-dollar-off",
      "amount_off":2000,
      "currency":"USD",
      "duration":"once",
      "percent_off":null,
      "redeem_by":null,
      "created_at":"2017-12-19T14:42:18.000Z",
      "updated_at":"2017-12-19T14:42:18.000Z"
    },
    ...
  ],
  "count": 603
}
```

Here the response carries the total, so you don't pass it.

```javascript
Coupon.get("all", {resource: "admin", planId: 6}).then(res => {
  res.resources; // all instances of Coupon
  res.count; // total number of coupons
});
// GET "/admin/plans/6/coupons?current-page=1"
// GET "/admin/plans/6/coupons?current-page=2"
// ...
```

### Fetching resources from other API endpoints

Pass the name of the endpoint instead of `"all"`. Other options are sent as params.

```javascript
Coupon.get("used", {foo: "bar", baz: 13}).then(coupons => {});
// GET "/user/coupons/used?foo=bar&baz=13&page=1"
```

### Fetching a specific page

Pass a `page` param.

```javascript
Coupon.get("recent", {
  resource: "admin",
  planId: 6,
  total: 414,
  page: 4,
  foo: 10
}).then(coupons => {});
// GET "/admin/plans/6/coupons/recent?page=4&foo=10&current-page=4"
```

## Fetching a single resource 💃

`find` fetches a single resource. The server should respond with a plain JSON object with remote names of attributes as keys.
`find` returns `null` on a 404 response.

```javascript
Coupon.find(25).then(coupon => {});
// GET "/user/coupons/25"

// or pass an object

Coupon.find({id: 25}).then(coupon => {});
// GET "/user/coupons/25"

// You can also specify a resource and pass additional params

Coupon.find({id: 25, resource: "admin", planId: 8, foo: 12, bar: "baz"}).then(coupon => {});
// GET "/admin/plans/8/coupons/25?foo=12&bar=baz"
```

## Sending requests 🏹

Every model inherits from `Models.Base` static and instance methods for sending `get` `post` `put` `patch` `delete` requests to the server.

```javascript
Coupon.patch("used", {resource: "admin", planId: 9, ids: [1,2,3,4]}).then(resp => {});
// PATCH "/admin/plans/9/coupons/used"
// body: {"ids":[1,2,3,4],"current-page":1}

Coupon.find({id: 25, resource: "admin", planId: 8}).then(coupon => {
  coupon.planId = 8; // set planId explicitly if API does not return it
  coupon.patch("use", {foo: "bar", baz: 102}).then(resp => {});
  // PATCH "/admin/plans/8/coupons/25/use"
  // body: {"foo":"bar","baz":102}
});
```

Instance requests reject with the `Response` on a 5xx. Below that they read the body whatever the status — so a rejected write can answer `{ ok: false, errors }` with a `422` — and reject with the `Response` when there is no JSON body to read (an HTML error page, an empty `404`). Static requests parse the body without looking at the status.

## Validations ✅

```javascript
const coupon = new Coupon({ percentOff: 50 });
coupon.isValid();   // false
coupon.isInvalid(); // true
coupon.errors; // { stripeId: ["can't be blank", "is invalid"],
               //   duration: ["can't be blank", "is not included in the list"]
               // }
```

The validators mirror the built-in [Rails](https://guides.rubyonrails.org/active_record_validations.html) ones, except for _uniqueness_. See the [source code](https://github.com/artofcodelabs/restmo/tree/master/src/validators) for their options.

## Saving ✍️

`save` sends `POST` for a new record and `PUT` for an existing one. Respond with `{ ok: true, data }` or `{ ok: false, errors }`: errors keyed by remote attribute names are assigned to the object.

```javascript
const coupon = new Coupon({
  resource: "admin",
  planId: 19,
  percentOff: 50
});
coupon.save().then(resp => {
// POST "/admin/plans/19/coupons"
// body: {"coupon":{"stripe_id":null,"percent_off":50,"amount_off":null,"duration":null,"redeem_by":null}}
  resp; // { ok: false,
        //   errors: {
        //     stripe_id: ["can't be blank", "is invalid"],
        //     duration: ["can't be blank", "is not included in the list"]
        //   }
        // }
  coupon.errors; // { stripeId: ["can't be blank", "is invalid"],
                 //   duration: ["can't be blank", "is not included in the list"]
                 // }
});
```

### Updating a single attribute

`updateAttribute` sends only one attribute in a `PUT` request. Remote errors are assigned to the object the same way as in `save`.

```javascript
Coupon.find({id: 25, resource: "admin", planId: 8}).then(coupon => {
  coupon.planId = 8; // set planId explicitly if API does not return it
  coupon.percentOff = 40;
  coupon.updateAttribute("percentOff").then(resp => {});
  // PUT "/admin/plans/8/coupons/25"
  // body: {"coupon":{"percent_off":40}}
});
```

⚠️ Like `save`, `updateAttribute` assigns errors whatever the status the response carries, so a `422` works. See _Sending requests_ for the full contract.

## Reloading ♻️

`reload` fetches the record again and returns a fresh copy.

```javascript
const coupon = await Coupon.find({ id: 25, resource: "admin", planId: 8 });
coupon.planId = 8; // set planId explicitly if API does not return it
coupon; // Coupon { ... id: 25, duration: "once", percentOff: 30 }

// percent_off and duration change on the server ...

const fresh = await coupon.reload(); // GET "/admin/plans/8/coupons/25"
fresh; // Coupon { ... id: 25, duration: "forever", percentOff: 50 }
```

## Dirty object 🧙🏽‍♂️

`changes(fresh)` compares a record with a fresh copy fetched from the server and returns the attributes that differ as `{ is, was }`. It reports every difference, whether the server or you changed the value: an attribute you edited locally shows up too, and `applyChanges` replaces it with the server's value.

```javascript
const coupon = await Coupon.find({ id: 25, resource: "admin", planId: 8 });
coupon; // Coupon { ... id: 25, duration: "once", percentOff: 30 }

coupon.percentOff = 40; // you edit it locally

// duration changes on the server ...

const fresh = await Coupon.find({ id: 25, resource: "admin", planId: 8 });
coupon.changes(fresh); // { percentOff: { is: 30, was: 40 },        <- your local edit
                       //   duration: { is: "forever", was: "once" } <- the server's change
                       // }
coupon.applyChanges(fresh);
coupon; // Coupon { ... id: 25, duration: "forever", percentOff: 30 } - your edit is gone
```

Without an argument, `changes()` and `applyChanges()` make no request: they diff against `Coupon.byId(coupon.id)`, which is `null` unless the model has a store (see `add` and `byId` below), so `changes()` returns `{}`.

## Useful methods 🔧

### `Models.Base` static methods

* `getIdentity()` - returns the model's `identity`. It throws an error if `identity` is not set.

* `getRemoteName()` - returns `remoteName` (if set) or `identity`. Its lowercased value is used as the root key in `serialize` and to build the default resources URL.

* `add(record)` - called with every record built from a server response (`all`, `find`, `get`, ...). Does nothing by default: `Models.Base` keeps no records.

* `byId(id)` - returns the stored record with a given `id`. `changes()` and `applyChanges()` diff against it when called without an argument. Returns `null` by default.

  Override both to keep records in a store. A store with the same method names, like [Simplicit](https://github.com/artofcodelabs/simplicit)'s `Reactive`, takes over just by being mixed in:

  ```javascript
  class Article extends Reactive(Models.Base) {} // fetched records land in Reactive's collection
  ```

### `Models.Base` instance methods

* `assignAttr(name, val)` - converts `val` to the attribute's `type` and assigns it

* `attributes()` - returns a plain object with `id` and all attributes defined in the `attributes` property, e.g. `{ id: 25, stripeId: "...", percentOff: 30, ... }`

* `serialize(attr = null)` - returns the object in the format sent by `save`, with remote names as keys, e.g. `{ coupon: { stripe_id: "...", percent_off: 30, ... } }`. Pass an attribute name to serialize only that one.

* `clone()` - returns a copy of the record with the same attributes

* `isEmpty()` - returns `true` if `id` and all attributes are `null`

* `addErrorMessage(message, { for: attrName })` - adds an error message to `errors`. Use it in custom validation methods (see `futureRedeemBy` in _Anatomy of the model_).

* `getAttrRemoteName(attrName)` - returns the remote name of an attribute, e.g. `"percent_off"` for `"percentOff"`

* `getAttrName(remoteName)` - the opposite of `getAttrRemoteName`

* `toKey()` - returns a unique key of the instance, e.g. `"coupon_25"`. Handy as a `key` when rendering lists.

# 🇵🇱 i18n

Translate the [base English file](https://github.com/artofcodelabs/restmo/blob/master/src/locales/en.js):

```javascript
// locales/pl.js

const pl = {
  variants: {},
  attributes: {},
  errors: {
    messages: {
      blank: "nie może być puste",
      inclusion: "nie jest na liście dopuszczalnych wartości",
      invalid: "jest nieprawidłowe",
      // ...
    }
  }
};

export default pl;
```

Then assign it to `I18n` and set the locale:

```javascript
import { Config, I18n } from "restmo";
import pl from "locales/pl";

Object.assign(I18n, { pl });
Config.locale = "pl";

const coupon = new Coupon({ percentOff: 50 });
coupon.isValid(); // false
coupon.errors; // { stripeId: ["nie może być puste", "jest nieprawidłowe"],
               //   duration: ["nie może być puste", "nie jest na liście dopuszczalnych wartości"]
               // }
```

# 👩🏽‍🔬 Tests

```bash
$ npm run test
```

# 📈 Changelog

## 1.1.0  _(2026-12-17)_

* [fix] instance requests (`updateAttribute`, `get`, `post`, `put`, `patch`, `delete`) no longer hang on a 4xx.
  The body is read whatever the status, so `{ ok: false, errors }` sent with a `422` is assigned exactly as `save` assigns it,
  and a 2xx is no longer required to report a rejected write.
  A response whose body isn't JSON (an HTML error page, an empty `404`) rejects with the `Response`,
  giving the caller the status instead of a `SyntaxError` about the body. A 5xx still rejects with the `Response`

## 1.0.0  _(2026-12-16)_

* **Breaking:** renamed from `loco-js-model` to `restmo`. This release continues `loco-js-model` 2.0.0
* **Breaking:** server responses are read from `ok` instead of `success`: `{ ok: true, data }` on success, `{ ok: false, errors }` on failure
* **Breaking:** requests go through `fetch` instead of `XMLHttpRequest`.
  A request that never reaches the server rejects with `fetch`'s `TypeError`,
  and a 5xx response to an instance request (`updateAttribute`, `get`, `post`, `put`, `patch`, `delete`) rejects with the `Response`
* **Breaking:** the package is an ES module only (`dist/restmo.mjs`)
* **Breaking:** the `IdentityMap` is gone: `Models.Base` keeps no records.
  Pass the fresh copy to `changes(fresh)` and `applyChanges(fresh)`, or give the model a store with `add` and `byId`.
* **Breaking:** a model's static `authorizationHeader` wins over `Config.authorizationHeader`; `null` sends no header
* **Breaking:** removed the static `getAttribRemoteName(attr)` (use the instance's `getAttrRemoteName(attr)`) and `setResource(name)` (assign `resource`)
* [feature] static `add(record)` and `byId(id)` let a store (e.g. Simplicit's `Reactive`) take every fetched record
  and give `changes()` the record to diff against. Both are no-ops by default
* [feature] `changes(currentObj)` and `applyChanges(currentObj)` diff against an object you pass; `changes()` is empty when there's nothing to diff against
* [feature] `clone()` returns a copy of the record with the same attributes
* custom validators don't need a static `identity` anymore, and each validation gets its own validator instance.
  `addError(messageKey)` adds the `message` option, or the locale's message for that key
* rewritten from CoffeeScript to JavaScript

Earlier releases were published as `loco-js-model`.

# 📜 License

restmo is released under the [MIT License](https://opensource.org/licenses/MIT).

# 👨‍🏭 Author

Zbigniew Humeniuk from [Art of Code](https://artofcode.co)
