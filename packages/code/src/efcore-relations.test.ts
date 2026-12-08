// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { column, columns, context, ef, names, relation, table } from './efcore-test-helpers';

describe('EF Core: flere relationer mellem de samme to entiteter', () => {
  const GIGS = `#nullable enable
    public class Venue { public int Id {get;set;}
      [InverseProperty(nameof(Gig.HomeVenue))] public List<Gig> HomeGigs {get;set;} = new();
      [InverseProperty(nameof(Gig.AwayVenue))] public List<Gig> AwayGigs {get;set;} = new(); }
    public class Gig { public int Id {get;set;}
      public int HomeVenueId {get;set;} public Venue HomeVenue {get;set;} = null!;
      public int? AwayVenueId {get;set;} public Venue? AwayVenue {get;set;} }`;

  it('[InverseProperty] giver hver relation sin egen fremmednøgle', async () => {
    const m = await ef(`${GIGS}${context({ Venue: 'Venues', Gig: 'Gigs' })}`);
    expect(m.model.relations.filter((r) => r.source === 'Gigs')).toHaveLength(2);
    expect(relation(m, 'Gigs', 'Venues', 'HomeVenueId')).toMatchObject({
      targetCardinality: 'one',
    });
    expect(relation(m, 'Gigs', 'Venues', 'AwayVenueId')).toMatchObject({
      targetCardinality: 'zero-or-one',
    });
    expect(m.warnings).toEqual([]);
  });

  it('fluent API: to HasOne/WithMany til samme entitet med hver sin fremmednøgle', async () => {
    const m = await ef(`#nullable enable
      public class Person { public int Id {get;set;} }
      public class Message { public int Id {get;set;} public int SenderId {get;set;} public int ReceiverId {get;set;}
        public Person Sender {get;set;} = null!; public Person Receiver {get;set;} = null!; }
      ${context(
        { Person: 'People', Message: 'Messages' },
        `modelBuilder.Entity<Message>().HasOne(x => x.Sender).WithMany().HasForeignKey(x => x.SenderId).OnDelete(DeleteBehavior.Restrict);
         modelBuilder.Entity<Message>().HasOne(x => x.Receiver).WithMany().HasForeignKey(x => x.ReceiverId).OnDelete(DeleteBehavior.NoAction);`,
      )}`);
    expect(relation(m, 'Messages', 'People', 'SenderId').onDelete).toBe('Restrict');
    expect(relation(m, 'Messages', 'People', 'ReceiverId').onDelete).toBe('NoAction');
  });

  it('uden InverseProperty får to navigationer til samme entitet hver sin skygge-fremmednøgle', async () => {
    const m = await ef(`#nullable enable
      public class Person { public int Id {get;set;} }
      public class Message { public int Id {get;set;} public Person Sender {get;set;} = null!; public Person Receiver {get;set;} = null!; }
      ${context({ Person: 'People', Message: 'Messages' })}`);
    expect(columns(m, 'Messages').sort()).toEqual(['Id', 'ReceiverId', 'SenderId']);
    expect(m.model.relations.filter((r) => r.source === 'Messages')).toHaveLength(2);
  });

  it('en selv-relation (forælder og børn)', async () => {
    const m = await ef(`#nullable enable
      public class Category { public int Id {get;set;} public int? ParentId {get;set;} public Category? Parent {get;set;} public List<Category> Children {get;set;} = new(); }
      ${context({ Category: 'Categories' })}`);
    expect(m.model.relations).toHaveLength(1);
    expect(relation(m, 'Categories', 'Categories')).toMatchObject({
      targetCardinality: 'zero-or-one',
      foreignKey: { columns: ['ParentId'], references: ['Id'] },
    });
  });
});

describe('EF Core: sletteadfærd og nøgler', () => {
  const PAIR = `#nullable enable
    public class Blog { public int Id {get;set;} public List<Post> Posts {get;set;} = new(); }
    public class Post { public int Id {get;set;} public int BlogId {get;set;} public Blog Blog {get;set;} = null!; }`;

  it.each(['Cascade', 'Restrict', 'SetNull', 'ClientSetNull', 'NoAction', 'ClientCascade'])(
    'OnDelete(DeleteBehavior.%s) lægges på relationen',
    async (behavior) => {
      const m = await ef(
        `${PAIR}${context({ Blog: 'Blogs', Post: 'Posts' }, `modelBuilder.Entity<Post>().HasOne(p => p.Blog).WithMany(b => b.Posts).OnDelete(DeleteBehavior.${behavior});`)}`,
      );
      expect(relation(m, 'Posts', 'Blogs').onDelete).toBe(behavior);
    },
  );

  it('uden OnDelete er sletteadfærden ikke angivet', async () => {
    const m = await ef(`${PAIR}${context({ Blog: 'Blogs', Post: 'Posts' })}`);
    expect(relation(m, 'Posts', 'Blogs').onDelete).toBeUndefined();
  });

  it('HasPrincipalKey peger på en anden kolonne end primærnøglen', async () => {
    const m = await ef(`#nullable enable
      public class Country { public int Id {get;set;} public string Code {get;set;} = ""; }
      public class City { public int Id {get;set;} public string CountryCode {get;set;} = ""; public Country Country {get;set;} = null!; }
      ${context({ Country: 'Countries', City: 'Cities' }, `modelBuilder.Entity<City>().HasOne(c => c.Country).WithMany().HasForeignKey(c => c.CountryCode).HasPrincipalKey(c => c.Code);`)}`);
    expect(relation(m, 'Cities', 'Countries').foreignKey).toEqual({
      side: 'source',
      columns: ['CountryCode'],
      references: ['Code'],
    });
  });

  it('en sammensat fremmednøgle', async () => {
    const m = await ef(`#nullable enable
      public class Parent { public int A {get;set;} public int B {get;set;} public List<Child> Children {get;set;} = new(); }
      public class Child { public int Id {get;set;} public int PA {get;set;} public int PB {get;set;} public Parent Parent {get;set;} = null!; }
      ${context(
        { Parent: 'Parents', Child: 'Children' },
        `modelBuilder.Entity<Parent>().HasKey(p => new { p.A, p.B });
        modelBuilder.Entity<Child>().HasOne(c => c.Parent).WithMany(p => p.Children).HasForeignKey(c => new { c.PA, c.PB });`,
      )}`);
    expect(relation(m, 'Children', 'Parents').foreignKey).toEqual({
      side: 'source',
      columns: ['PA', 'PB'],
      references: ['A', 'B'],
    });
  });
});

describe('EF Core: mange-til-mange', () => {
  const POSTS = `#nullable enable
    public class Post { public int Id {get;set;} public List<Tag> Tags {get;set;} = new(); }
    public class Tag { public int Id {get;set;} public List<Post> Posts {get;set;} = new(); }`;

  it('implicit koblingstabel: navne efter navigationerne, sammensat nøgle', async () => {
    const m = await ef(`${POSTS}${context({ Post: 'Posts', Tag: 'Tags' })}`);
    expect(columns(m, 'PostTag')).toEqual(['PostsId', 'TagsId']);
    expect(table(m, 'PostTag').attributes.every((a) => a.pk)).toBe(true);
    expect(m.model.relations.filter((r) => r.source === 'PostTag')).toHaveLength(2);
  });

  it('UsingEntity med eget tabelnavn og en ekstra kolonne', async () => {
    const m = await ef(
      `${POSTS}${context(
        { Post: 'Posts', Tag: 'Tags' },
        `modelBuilder.Entity<Post>().HasMany(p => p.Tags).WithMany(t => t.Posts).UsingEntity<Dictionary<string, object>>("post_tags",
        j => j.HasOne<Tag>().WithMany().HasForeignKey("tag_id").OnDelete(DeleteBehavior.Cascade),
        j => j.HasOne<Post>().WithMany().HasForeignKey("post_id"),
        j => { j.Property<DateTime>("AddedOn"); });`,
      )}`,
    );
    expect(columns(m, 'post_tags').sort()).toEqual(['AddedOn', 'post_id', 'tag_id']);
    expect(column(m, 'post_tags', 'AddedOn')).toMatchObject({ type: 'datetime', pk: false });
    expect(relation(m, 'post_tags', 'Tags').onDelete).toBe('Cascade');
    expect(relation(m, 'post_tags', 'Posts').foreignKey?.columns).toEqual(['post_id']);
  });

  it('UsingEntity med en koblingsklasse med egne kolonner', async () => {
    const m = await ef(`${POSTS}
      public class PostTag { public int PostId {get;set;} public int TagId {get;set;} public DateTime AddedOn {get;set;} public Post Post {get;set;} = null!; public Tag Tag {get;set;} = null!; }
      ${context(
        { Post: 'Posts', Tag: 'Tags' },
        `modelBuilder.Entity<Post>().HasMany(p => p.Tags).WithMany(t => t.Posts).UsingEntity<PostTag>(j => { j.ToTable("TaggedPosts"); j.HasKey(x => new { x.PostId, x.TagId }); });`,
      )}`);
    expect(names(m)).toEqual(['Posts', 'TaggedPosts', 'Tags']);
    expect(columns(m, 'TaggedPosts').sort()).toEqual(['AddedOn', 'PostId', 'TagId']);
    expect(
      table(m, 'TaggedPosts')
        .attributes.filter((a) => a.pk)
        .map((a) => a.name)
        .sort(),
    ).toEqual(['PostId', 'TagId']);
    expect(m.model.relations.filter((r) => r.source === 'TaggedPosts')).toHaveLength(2);
  });

  it('en mange-til-mange-relation med egen koblingsentitet (to en-til-mange) er almindelige entiteter', async () => {
    const m = await ef(`#nullable enable
      public class Student { public int Id {get;set;} public List<Enrollment> Enrollments {get;set;} = new(); }
      public class Course { public int Id {get;set;} public List<Enrollment> Enrollments {get;set;} = new(); }
      public class Enrollment { public int StudentId {get;set;} public int CourseId {get;set;} public int Grade {get;set;} public Student Student {get;set;} = null!; public Course Course {get;set;} = null!; }
      ${context({ Student: 'Students', Course: 'Courses', Enrollment: 'Enrollments' }, `modelBuilder.Entity<Enrollment>().HasKey(e => new { e.StudentId, e.CourseId });`)}`);
    expect(relation(m, 'Enrollments', 'Students').identifying).toBe(true);
    expect(relation(m, 'Enrollments', 'Courses').identifying).toBe(true);
  });
});
